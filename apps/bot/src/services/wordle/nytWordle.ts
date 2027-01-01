import { previousRecifeDate } from '@marquinhos/commands/games/termoDate';
import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import { gameChannelPermissions } from '@marquinhos/ui/gameChannels';
import { nytWordleImage } from '@marquinhos/ui/screens/nytWordle';
import { isDefiniteRejection } from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import {
  AttachmentBuilder,
  ChannelType,
  EmbedBuilder,
  type Client,
  type Guild,
} from 'discord.js';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { claimNytWordle, getWordleConfig, releaseNytWordle } from './wordleApi';

export async function nytReveal(date: string) {
  if (date !== previousRecifeDate())
    throw new Error('Expected yesterday’s Wordle');
  const response = await fetch(
    `https://www.nytimes.com/svc/wordle/v2/${date}.json`,
    { signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new Error(`NYT Wordle HTTP ${response.status}`);
  const { solution, days_since_launch: edition } = z
    .object({
      print_date: z.literal(date),
      solution: z.string().regex(/^[a-zA-Z]{5}$/),
      days_since_launch: z.number().int().nonnegative(),
    })
    .parse(await response.json());
  const display = date.split('-').reverse().join('/');
  const image = await nytWordleImage(solution);
  const name = `wordle-${date}.png`;
  return {
    embeds: [
      new EmbedBuilder()
        .setTitle(`Wordle #${edition} · ${display}`)
        .setColor(0x538d4e)
        .setImage(`attachment://${name}`),
    ],
    files: [
      new AttachmentBuilder(image, {
        name,
        description: `Palavra de ontem: ${solution.toUpperCase()}`,
      }),
    ],
  };
}

/** Only release a fresh claim when Discord confirms it rejected the message. */
export async function sendNytWordleAnnouncement(
  guild: Guild,
  date: string,
  options: {
    resend?: boolean;
    refresh?: boolean;
    prepare?: () => ReturnType<typeof nytReveal>;
  } = {},
) {
  const {
    data: { nytChannelId: id },
  } = await getWordleConfig(guild.id, options.refresh ?? true);
  if (!id) return 'disabled';
  if (!isDevelopmentChannelAllowed({ guildId: guild.id, channelId: id }))
    return 'blocked';
  const channel = await guild.channels.fetch(id);
  if (
    channel?.type !== ChannelType.GuildText ||
    !channel.permissionsFor(guild.client.user)?.has(gameChannelPermissions)
  )
    return 'unavailable';
  const message = await (options.prepare?.() ?? nytReveal(date));
  if (date !== previousRecifeDate()) return 'expired';
  const { claimed, claimId } = await claimNytWordle(
    guild.id,
    id,
    date,
    options.resend ?? false,
  );
  if (!claimed) {
    const { data } = await getWordleConfig(guild.id, true);
    if (!data.nytChannelId) return 'disabled';
    return data.nytChannelId === id ? 'reserved' : 'changed';
  }
  if (date !== previousRecifeDate()) return 'expired';
  try {
    // Discord REST retries reuse this nonce. An explicit resend gets its own.
    await channel.send({
      ...message,
      nonce: randomBytes(12).toString('hex'),
      enforceNonce: true,
    });
    return 'sent';
  } catch (error) {
    if (isDefiniteRejection(error)) {
      if (claimId) await releaseNytWordle(guild.id, claimId);
      return 'rejected';
    }
    logger.warn(
      `NYT Wordle: delivery uncertain for ${guild.id} on ${date}`,
      error,
    );
    return 'uncertain';
  }
}

const MAX_RETRIES = 6;

/** Called at startup, midnight and every five minutes. Retry only unfinished guilds. */
export function nytAnnouncer(client: Client<true>) {
  let day = '',
    running = false,
    startup = true;
  let pending = new Map<string, number>();
  let cached: ReturnType<typeof nytReveal> | undefined;
  return async () => {
    const date = previousRecifeDate();
    if (running) return;
    if (day !== date) {
      startup = !day;
      day = date;
      pending = new Map([...client.guilds.cache.keys()].map((id) => [id, 0]));
      cached = undefined;
    }
    if (!pending.size) return;
    running = true;
    let sourceFailed = false;
    const prepare = () =>
      (cached ??= nytReveal(date).catch((error) => {
        sourceFailed = true;
        cached = undefined;
        throw error;
      }));
    try {
      for (const [id, retries] of pending) {
        const guild = client.guilds.cache.get(id);
        if (!guild) {
          pending.delete(id);
          continue;
        }
        try {
          const status = await sendNytWordleAnnouncement(guild, date, {
            prepare,
            refresh: !startup || retries > 0,
          });
          if (
            status !== 'unavailable' &&
            status !== 'rejected' &&
            status !== 'changed'
          ) {
            pending.delete(id);
            continue;
          }
          logger.warn(`NYT Wordle: ${status} for ${id} on ${date}`);
        } catch (error) {
          logger.warn(`NYT Wordle: preparation failed for ${id}`, error);
          if (sourceFailed) return;
        }
        if (retries >= MAX_RETRIES) pending.delete(id);
        else pending.set(id, retries + 1);
      }
    } finally {
      running = false;
    }
  };
}
