import { HttpError } from '@marquinhos/api-client/bot';
import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import type { WordleGuessResult } from '@marquinhos/contracts/http/routes/wordle/schemas';
import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import {
  claimWordleAnnouncementDelivery,
  completeWordleAnnouncementDelivery,
  getUserWordleSession,
  getWordleAnnouncementDeliveries,
  getWordleConfig,
  getWordleStats,
  getWordleTheme,
  recordWordlePresence,
  releaseWordleAnnouncementDelivery,
  submitWordleGuess,
  validateWordleGuess,
} from '@marquinhos/services/wordle/wordleApi';
import { writeWordleDraft } from '@marquinhos/services/wordle/wordleDrafts';
import { requireGuildMember } from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import { Command } from '@sapphire/framework';
import {
  MessageFlags,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { deliverTermoWinToDiscord } from './deliverTermoWin';
import { buildKeyboardAttachment, buildTermoActionRow } from './termoResponse';

const ERROR_INTERACTION_TTL_MS = 15 * 60 * 1000;
const MAX_ERROR_INTERACTIONS = 500;
const previousErrorInteractions = new Map<
  string,
  { interaction: ChatInputCommandInteraction; expiresAt: number }
>();

function recordErrorInteraction(
  userId: string,
  interaction: ChatInputCommandInteraction,
): void {
  const now = Date.now();
  for (const [key, entry] of previousErrorInteractions) {
    if (entry.expiresAt <= now) {
      previousErrorInteractions.delete(key);
    }
  }
  while (previousErrorInteractions.size >= MAX_ERROR_INTERACTIONS) {
    const oldestKey = previousErrorInteractions.keys().next().value;
    if (oldestKey === undefined) break;
    previousErrorInteractions.delete(oldestKey);
  }
  previousErrorInteractions.set(userId, {
    interaction,
    expiresAt: now + ERROR_INTERACTION_TTL_MS,
  });
}
const latestAutocompleteDraft = new Map<string, symbol>();

export class TermoCommand extends MarquinhosCommand {
  public constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions['termo']);
  }

  override async chatInputRun(interaction: ChatInputCommandInteraction) {
    await this.handleJogar(interaction);
  }

  private async handleJogar(
    interaction: ChatInputCommandInteraction,
  ): Promise<void> {
    if (!interaction.guildId) {
      await interaction.reply({
        content: '❌ O Terminhos só pode ser jogado no Devaneios.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const configResponse = await getWordleConfig(interaction.guildId);
    const channelId = configResponse.data.channelId;
    if (!channelId) {
      await interaction.editReply({
        content: '❌ O Terminhos não está configurado.',
      });
      return;
    }

    const channel = await interaction
      .guild!.channels.fetch(channelId)
      .catch(() => null);
    if (!channel || !channel.isTextBased()) {
      await interaction.editReply({
        content: '❌ O canal configurado para o Terminhos é inválido.',
      });
      return;
    }

    if (channelId !== interaction.channelId) {
      await interaction.editReply({
        content: `❌ Por favor, jogue o Terminhos no canal <#${channelId}>.`,
      });
      return;
    }

    const userId = interaction.user.id;
    const prevEntry = previousErrorInteractions.get(userId);
    if (prevEntry) {
      previousErrorInteractions.delete(userId);
      if (prevEntry.expiresAt > Date.now()) {
        prevEntry.interaction.deleteReply().catch(() => {
          logger.warn(
            `Termo: failed to delete previous error message for user ${userId}`,
          );
        });
      }
    }

    const guess = interaction.options.getString('palpite', false)?.trim();

    if (!guess) {
      await recordWordlePresence(userId, interaction.guildId).catch(
        (error: unknown) => {
          logger.warn(
            `Termo: failed to record presence for user ${userId}`,
            error,
          );
        },
      );
      const userAttemptsResponse = await getUserWordleSession(
        userId,
        interaction.guildId,
      );
      const result = userAttemptsResponse.data;
      if (!result || result.guesses.length === 0) {
        await interaction.editReply({
          content: '❌ Você ainda não tentou nenhuma vez.',
        });
        return;
      }
      const wordLength = result.guesses[0].guess.length;
      const attachment = await buildKeyboardAttachment(
        result.guesses,
        wordLength,
        {
          maxAttempts: result.attempts,
          appearance: await getWordleTheme(interaction.guildId),
        },
      );
      await interaction.editReply({
        files: [attachment],
        components: [buildTermoActionRow()],
      });
      return;
    }

    let result: WordleGuessResult;
    try {
      const response = await submitWordleGuess(
        interaction.user.id,
        interaction.guildId,
        guess,
      );
      result = response.data;
    } catch (err: unknown) {
      let message = 'Erro ao processar tentativa.';
      const errData = err instanceof HttpError ? err.response?.data : undefined;
      if (
        errData &&
        typeof errData === 'object' &&
        'message' in errData &&
        typeof errData.message === 'string'
      ) {
        message = errData.message;
      }
      await interaction.editReply({ content: `❌ ${message}` });
      recordErrorInteraction(userId, interaction);
      return;
    }

    previousErrorInteractions.delete(userId);
    const attachment = await buildKeyboardAttachment(
      result.guesses,
      result.wordLength,
      {
        maxAttempts: result.attempts,
        appearance: await getWordleTheme(interaction.guildId),
        status: result.solved ? { attempts: result.attempts } : undefined,
      },
    );

    await interaction.editReply({
      files: [attachment],
      components: [buildTermoActionRow()],
    });

    if (result.solved) {
      try {
        // The guess response has no word date; select this user's latest pending win.
        const pending = (
          await getWordleAnnouncementDeliveries(interaction.guildId)
        ).data;
        const win = pending
          .filter((item) => item.userId === userId)
          .sort((a, b) => b.wordDate.localeCompare(a.wordDate))[0];
        if (!win) return;

        const name =
          requireGuildMember(interaction.member, interaction).nickname ||
          interaction.user.displayName ||
          interaction.user.username ||
          interaction.user.globalName ||
          'Alguém';

        await deliverTermoWinToDiscord({
          client: this.container.client,
          api: {
            claimWordleAnnouncementDelivery,
            completeWordleAnnouncementDelivery,
            releaseWordleAnnouncementDelivery,
          },
          guildId: interaction.guildId,
          userId,
          wordDate: win.wordDate,
          channelId,
          name,
        });
      } catch (error) {
        logger.warn(
          'Terminhos: immediate win delivery failed; poller will retry',
          { userId, guildId: interaction.guildId, error },
        );
      }
    }
  }

  override async autocompleteRun(interaction: AutocompleteInteraction) {
    if (!isDevelopmentChannelAllowed(interaction))
      return interaction.respond([]);
    const guess = interaction.options.getFocused().trim();
    if (!interaction.guildId) {
      await interaction.respond([]);
      return;
    }
    // The draft is a side effect: it must not delay or suppress the suggestion
    // inside Discord's three-second autocomplete window.
    void this.saveAutocompleteDraft(
      interaction.user.id,
      interaction.guildId,
      guess,
    );
    try {
      if (guess.length < 5 || guess.length > 6) {
        await interaction.respond([]);
        return;
      }
      const response = await validateWordleGuess(interaction.guildId, guess);
      const result = response.data;
      if (!result.valid) {
        await interaction.respond([]);
        return;
      }
      await interaction.respond([{ name: guess, value: guess }]);
    } catch {
      await interaction.respond([]);
    }
  }

  private async saveAutocompleteDraft(
    userId: string,
    guildId: string,
    guess: string,
  ): Promise<void> {
    const requestKey = JSON.stringify([userId, guildId]);
    const requestToken = Symbol();
    latestAutocompleteDraft.set(requestKey, requestToken);
    const isLatestRequest = () =>
      latestAutocompleteDraft.get(requestKey) === requestToken;
    try {
      const letters = [...guess.toLocaleLowerCase('pt-BR')];
      // A draft cell holds one UTF-16 unit; anything else cannot be a guess.
      if (letters.some((letter) => letter.length !== 1)) return;
      const [daily, session] = await Promise.all([
        getWordleStats(guildId),
        getUserWordleSession(userId, guildId),
      ]);
      if (!isLatestRequest()) return;
      const wordLength = daily.data.wordLength;
      const oversized = letters.length > wordLength;
      const cells = Array.from(
        { length: wordLength },
        (_, index) => letters[index] ?? '',
      );
      if (oversized) cells[wordLength - 1] = '';
      await writeWordleDraft(
        userId,
        guildId,
        {
          date: daily.data.wordDate,
          rowIndex: session.data?.attempts ?? 0,
          cells,
          activeIndex: Math.min(letters.length, wordLength - 1),
        },
        isLatestRequest,
      );
    } catch (error) {
      logger.warn(`Termo: failed to save draft for user ${userId}`, error);
    } finally {
      if (latestAutocompleteDraft.get(requestKey) === requestToken)
        latestAutocompleteDraft.delete(requestKey);
    }
  }
}
