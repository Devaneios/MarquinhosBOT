import type { GameId } from '@marquinhos/contracts/activity/gameId';
import {
  sharedGameSchema,
  type PlayingMember,
  type SharedGame,
} from '@marquinhos/contracts/http/routes/activity';
import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AppConfig } from 'config/app.config';
import { RedisService } from 'redis/redis.service';
import { z } from 'zod';

const snowflake = z.string().regex(/^\d{1,20}$/);
const instanceSchema = z.object({
  application_id: snowflake,
  instance_id: z.string(),
  users: z.array(snowflake),
  location: z.object({
    kind: z.literal('gc'),
    guild_id: snowflake,
    channel_id: snowflake,
  }),
});
type Instance = z.infer<typeof instanceSchema>;
const PRESENCE_TTL_MS = 45_000;

@Injectable()
export class ActivityPresenceService {
  constructor(
    private readonly cache: RedisService,
    private readonly config: AppConfig,
  ) {}

  private async verify(
    instanceId: string,
    guild: string,
    user: string,
  ): Promise<Instance> {
    const app = this.config.discordClientId;
    const token = this.config.discordBotToken;
    if (!app || !token)
      throw new ServiceUnavailableException('Presence unavailable');
    const key = `presence:verified:${app}:${instanceId}`;
    const cached = await this.cache.getCached(key);
    let instance = cached ? instanceSchema.parse(JSON.parse(cached)) : null;
    if (!instance) {
      const response = await fetch(
        `https://discord.com/api/v10/applications/${app}/activity-instances/${encodeURIComponent(instanceId)}`,
        {
          headers: { Authorization: `Bot ${token}` },
          signal: AbortSignal.timeout(4000),
        },
      );
      if (response.status === 404)
        throw new ForbiddenException('Not an Activity participant');
      if (!response.ok)
        throw new ServiceUnavailableException('Presence unavailable');
      instance = instanceSchema.parse(await response.json());
      if (
        instance.application_id !== app ||
        instance.instance_id !== instanceId
      )
        throw new ForbiddenException('Not an Activity participant');
      await this.cache.setCached(key, JSON.stringify(instance), 5000);
    }
    if (instance.location.guild_id !== guild || !instance.users.includes(user))
      throw new ForbiddenException('Not an Activity participant');
    return instance;
  }

  private memberKey(instance: Instance, user: string) {
    return `presence:member:${instance.location.guild_id}:${instance.instance_id}:${user}`;
  }

  private async members(
    instance: Instance,
    exclude?: string,
  ): Promise<PlayingMember[]> {
    const users = instance.users.filter((id) => id !== exclude);
    const rows = await this.readMany(
      users.map((id) => this.memberKey(instance, id)),
    );
    return rows.flatMap((raw, i) =>
      raw && raw !== 'null'
        ? [{ userId: users[i]!, ...sharedGameSchema.parse(JSON.parse(raw)) }]
        : [],
    );
  }

  private async readMany(keys: string[]) {
    if (!keys.length) return [];
    const client = this.cache.getClient();
    return client
      ? client.mget(...keys)
      : Promise.all(keys.map((key) => this.cache.getCached(key)));
  }

  /** Refreshes only the authenticated user's opt-in. Discord supplies the channel and audience. */
  async sync(
    user: string,
    guild: string,
    instanceId: string,
    playing: SharedGame | null,
  ) {
    const instance = await this.verify(instanceId, guild, user);
    await this.cache.setCached(
      this.memberKey(instance, user),
      JSON.stringify(playing),
      playing ? PRESENCE_TTL_MS : 1000,
    );
    await this.cache.setCached(
      `presence:voice:${guild}:${instance.location.channel_id}`,
      JSON.stringify(instance),
      PRESENCE_TTL_MS,
    );
    return this.members(instance, user);
  }

  /** Returns only game counts, never identities, for the bot's voice channels. */
  async voice(guild: string, channelIds: string[]) {
    const ids = [...new Set(channelIds)];
    const snapshots = await this.readMany(
      ids.map((id) => `presence:voice:${guild}:${id}`),
    );
    const channels = await Promise.all(
      ids.map(async (channelId, index) => {
        const raw = snapshots[index];
        if (!raw) return null;
        const counts = new Map<GameId, number>();
        for (const member of await this.members(
          instanceSchema.parse(JSON.parse(raw)),
        )) {
          if (member.role === 'player' || member.role === 'solo')
            counts.set(member.game, (counts.get(member.game) ?? 0) + 1);
        }
        return counts.size
          ? {
              channelId,
              games: Array.from(counts, ([game, count]) => ({ game, count })),
            }
          : null;
      }),
    );
    return channels.filter((channel) => channel !== null);
  }
}
