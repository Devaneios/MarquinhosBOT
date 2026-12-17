import type {
  GuessRow,
  WordleAnnouncementDelivery,
} from '@marquinhos/contracts/wordle';
import { getWordleTheme } from '@marquinhos/services/wordle/wordleApi';
import { buildResultImage } from '@marquinhos/ui/screens/termo';
import { buildTermoAchievementCollage } from '@marquinhos/ui/screens/termoAchievementCollage';
import { baseEmbed } from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import {
  AttachmentBuilder,
  type Client,
  type EmbedBuilder,
  type GuildTextBasedChannel,
  type Message,
} from 'discord.js';
import { buildTermoWinActionRow } from './termoResponse';

export interface TermoWinResult {
  guesses: GuessRow[];
  attempts: number;
}

export interface AnnounceTermoWinOptions {
  showPlayButton?: boolean;
  achievements?: WordleAnnouncementDelivery['achievements'];
  nonce?: string;
}

export const ACHIEVEMENT_EMBED_FOOTER = 'Conquistas obtidas nesta partida';
export const ACHIEVEMENT_ATTACHMENT_NAME = 'conquistas.png';

/** Builds only the win's attributed unlocks; unavailable artwork preserves text. */
export async function buildTermoAchievementEmbed(
  client: Client,
  name: string,
  achievements: WordleAnnouncementDelivery['achievements'],
): Promise<{ embed: EmbedBuilder; files: AttachmentBuilder[] }> {
  const names = achievements.map((achievement) => achievement.name).join(' · ');
  const embed = baseEmbed(client)
    .setTitle(`Novas conquistas de ${name}`)
    .setColor(0xffb000)
    .setDescription(
      names.length > 3800
        ? `${names.slice(0, 3750)}… Veja todas no cartão.`
        : names,
    )
    .setFooter({ text: ACHIEVEMENT_EMBED_FOOTER });
  try {
    const image = await buildTermoAchievementCollage(achievements);
    embed.setImage(`attachment://${ACHIEVEMENT_ATTACHMENT_NAME}`);
    return {
      embed,
      files: [
        new AttachmentBuilder(image, { name: ACHIEVEMENT_ATTACHMENT_NAME }),
      ],
    };
  } catch (error) {
    logger.warn('Terminhos: achievement artwork unavailable', { error });
    return { embed, files: [] };
  }
}

/** Sends a public win, optionally with its own achievement embed, and returns its identity. */
export async function announceTermoWin(
  client: Client,
  channel: GuildTextBasedChannel,
  name: string,
  result: TermoWinResult,
  { showPlayButton, achievements = [], nonce }: AnnounceTermoWinOptions = {},
): Promise<Message> {
  const imageBuffer = await buildResultImage(result.guesses, {
    appearance: await getWordleTheme(channel.guildId),
  });
  const attachment = new AttachmentBuilder(imageBuffer, {
    name: 'resultado.png',
  });
  const solvedMessage =
    result.attempts === 1
      ? 'acertou de primeira!'
      : `acertou em ${result.attempts} tentativa${result.attempts > 1 ? 's' : ''}!`;

  const embed = baseEmbed(client)
    .setTitle(`${name} ${solvedMessage}`)
    .setColor(0x588157)
    .setImage('attachment://resultado.png');

  const achievementContent =
    achievements.length > 0
      ? await buildTermoAchievementEmbed(client, name, achievements)
      : null;
  const message = await channel.send({
    embeds: [embed, ...(achievementContent ? [achievementContent.embed] : [])],
    files: [attachment, ...(achievementContent?.files ?? [])],
    components: showPlayButton ? [buildTermoWinActionRow()] : [],
    allowedMentions: { parse: [] },
    ...(nonce ? { nonce, enforceNonce: true } : {}),
  });

  try {
    if (result.attempts === 1) {
      const msg = await channel.send(
        `TAPORRA ${name} EU NUNCA ACREDITEI! ESPERO QUE NUNCA MAIS CONSIGA!`,
      );
      await msg
        .react?.('marquinhosverao:1192666622356361367')
        ?.catch(() => undefined);
    } else if (result.attempts === 2) {
      const msg = await channel.send(
        `OLOCO ${name} QUASE HEIN! DA PRÓXIMA VAI SER NO MÍNIMO 5!`,
      );
      await msg
        .react?.('marquinhosverao:1192666622356361367')
        ?.catch(() => undefined);
    }
  } catch (error) {
    // The result is already public; a failed joke must not cause a duplicate win.
    logger.warn('Terminhos: win follow-up unavailable', { error });
  }
  return message;
}
