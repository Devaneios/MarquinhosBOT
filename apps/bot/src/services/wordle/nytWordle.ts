import { previousRecifeDate } from '@marquinhos/commands/games/termoDate';
import { gameChannelPermissions } from '@marquinhos/ui/gameChannels';
import { nytWordleImage } from '@marquinhos/ui/screens/nytWordle';
import { logger } from '@marquinhos/utils/logger';
import {
  AttachmentBuilder,
  ChannelType,
  type Client,
  EmbedBuilder,
} from 'discord.js';
import { z } from 'zod';
import { claimNytWordle, getWordleConfig } from './wordleApi';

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

/** Retry preparation failures only. A Discord send may have succeeded even after a timeout. */
export function nytAnnouncer(client: Client<true>) {
  let finished = '',
    running = false;
  let cached: Awaited<ReturnType<typeof nytReveal>> | undefined;
  let cachedDate = '';
  return async () => {
    const date = previousRecifeDate();
    if (running || date === finished) return;
    running = true;
    let retry = false;
    try {
      for (const [guildId, guild] of client.guilds.cache) {
        try {
          const {
            data: { nytChannelId: id },
          } = await getWordleConfig(guildId, true);
          if (!id) continue;
          const channel = await guild.channels.fetch(id);
          if (
            channel?.type !== ChannelType.GuildText ||
            !channel.permissionsFor(client.user)?.has(gameChannelPermissions)
          )
            continue;
          if (!cached || cachedDate !== date) {
            try {
              cached = await nytReveal(date);
              cachedDate = date;
            } catch (error) {
              logger.warn('NYT Wordle: reveal unavailable', error);
              return;
            }
          }
          if (date !== previousRecifeDate()) return;
          if (await claimNytWordle(guildId, id, date)) {
            await channel
              .send(cached)
              .catch((error) =>
                logger.warn(
                  `NYT Wordle: delivery uncertain for ${guildId} on ${date}`,
                  error,
                ),
              );
          }
        } catch (error) {
          retry = true;
          logger.warn(`NYT Wordle: preparation failed for ${guildId}`, error);
        }
      }
      if (!retry) finished = date;
    } finally {
      running = false;
    }
  };
}
