import {
  getWordleDayGuesses,
  getWordleTheme,
} from '@marquinhos/services/wordle/wordleApi';
import { buildCrosswordImage } from '@marquinhos/ui/screens/termo';
import { baseEmbed } from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import { AttachmentBuilder, type Client, type TextChannel } from 'discord.js';
import { buildDailyLeaderboardAttachment } from './termoLeaderboardImage';
type ClosingResult = 'empty' | 'failed' | 'sent';

export async function sendTermoCrossword(
  client: Client<true>,
  guildId: string,
  channel: TextChannel,
  date: string,
): Promise<ClosingResult> {
  try {
    const response = await getWordleDayGuesses(guildId, date);
    const data = response.data;
    if (!data) return 'empty';
    if (data.wordDate !== date) return 'failed';

    const crosswordBuffer = await buildCrosswordImage(data.guesses, data.word, {
      appearance: await getWordleTheme(guildId),
    });
    const crosswordAttachment = new AttachmentBuilder(crosswordBuffer, {
      name: 'terminhos-cruzados.png',
    });

    const embed = baseEmbed(client)
      .setTitle(`Terminhos cruzados - ${data.word}`)
      .setColor(0x588157)
      .setImage('attachment://terminhos-cruzados.png');

    await channel.send({
      embeds: [embed],
      files: [crosswordAttachment],
    });
    return 'sent';
  } catch (err) {
    logger.warn(
      `Terminhos: failed to send crossword for guild ${guildId}:`,
      err,
    );
    return 'failed';
  }
}

export async function sendTermoLeaderboard(
  client: Client<true>,
  guildId: string,
  channel: TextChannel,
  wordDate: string,
): Promise<ClosingResult> {
  try {
    const leaderboard = await buildDailyLeaderboardAttachment(
      client,
      guildId,
      wordDate,
    );
    if (!leaderboard) return 'empty';

    const attachment = new AttachmentBuilder(leaderboard.buffer, {
      name: 'terminhos-ranking.png',
    });

    const embed = baseEmbed(client)
      .setTitle('Terminhos — Ranking do Dia')
      .setColor(0x588157)
      .setImage('attachment://terminhos-ranking.png');

    await channel.send({ embeds: [embed], files: [attachment] });
    return 'sent';
  } catch (err) {
    logger.warn(
      `Terminhos: failed to send leaderboard for guild ${guildId}:`,
      err,
    );
    return 'failed';
  }
}
