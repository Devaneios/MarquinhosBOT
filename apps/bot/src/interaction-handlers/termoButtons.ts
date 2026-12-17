import { buildTermoAchievementsReply } from '@marquinhos/commands/games/termoAchievements';
import {
  buildKeyboardAttachment,
  buildTermoActionRow,
  TERMO_BUTTON_ID_SET,
  TERMO_BUTTON_IDS,
} from '@marquinhos/commands/games/termoResponse';
import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import * as activityApi from '@marquinhos/services/activityApi';
import {
  getUserWordleSession,
  getWordleTheme,
} from '@marquinhos/services/wordle/wordleApi';
import { formatGuessesAsText } from '@marquinhos/ui/compounds/termo/text-fallback';
import { reportError } from '@marquinhos/utils/errorHandling';
import { logger } from '@marquinhos/utils/logger';
import {
  InteractionHandler,
  InteractionHandlerTypes,
} from '@sapphire/framework';
import { ButtonInteraction, MessageFlags } from 'discord.js';

// The launch is the interaction's first response, due within Discord's 3
// seconds, so a slow API only gets this long to record the intent first.
const RECORD_INTENT_DEADLINE_MS = 2000;

export async function handleTermoPlayButton(
  btn: Pick<ButtonInteraction, 'user' | 'guildId' | 'launchActivity'>,
  apiService: Pick<typeof activityApi, 'recordActivityDeepLink'> = activityApi,
) {
  if (!btn.guildId) return;
  // Non-fatal either way: worst case the Activity opens on the Hub instead
  // of jumping straight into Wordle.
  const recorded = apiService
    .recordActivityDeepLink(btn.user.id, btn.guildId, 'wordle')
    .catch((err) => logger.warn('Failed to record activity deep link:', err));
  let deadline: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    recorded,
    new Promise((resolve) => {
      deadline = setTimeout(resolve, RECORD_INTENT_DEADLINE_MS);
    }),
  ]);
  clearTimeout(deadline);
  await btn.launchActivity();
}

export class TermoButtonsHandler extends InteractionHandler {
  public constructor(ctx: InteractionHandler.LoaderContext) {
    super(ctx, { interactionHandlerType: InteractionHandlerTypes.Button });
  }

  override parse(interaction: ButtonInteraction) {
    if (!isDevelopmentChannelAllowed(interaction)) return this.none();
    if (TERMO_BUTTON_ID_SET.has(interaction.customId)) return this.some();
    return this.none();
  }

  override async run(btn: ButtonInteraction) {
    if (!btn.guildId) return;

    if (btn.customId === TERMO_BUTTON_IDS.link) {
      const url = btn.message.attachments.first()?.url;
      await btn.reply({
        content: url ?? '❌ URL da imagem não disponível.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (btn.customId === TERMO_BUTTON_IDS.play) {
      await handleTermoPlayButton(btn);
      return;
    }

    if (btn.customId === TERMO_BUTTON_IDS.achievements) {
      await btn.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const member = await btn.guild?.members
          .fetch(btn.user.id)
          .catch(() => null);
        const reply = await buildTermoAchievementsReply(
          btn.client,
          btn.guildId,
          {
            id: btn.user.id,
            displayName: member?.displayName ?? btn.user.displayName,
            avatarUrl: (member ?? btn.user).displayAvatarURL(),
          },
        );
        await btn.editReply(reply);
      } catch (error) {
        logger.error('Termo: failed to build achievements reply:', error);
        await btn.editReply({
          content: '❌ Não foi possível carregar suas conquistas.',
        });
      }
      return;
    }

    await btn.deferUpdate();

    try {
      const response = await getUserWordleSession(btn.user.id, btn.guildId);
      const result = response.data;

      if (!result || result.guesses.length === 0) {
        await btn.editReply({
          content: '❌ Você ainda não tentou nenhuma vez.',
        });
        return;
      }

      if (btn.customId === TERMO_BUTTON_IDS.text) {
        const text = formatGuessesAsText(result.guesses);
        await btn.editReply({ content: `**Suas tentativas:**\n${text}` });
        return;
      }

      if (btn.customId === TERMO_BUTTON_IDS.retry) {
        const wordLength = result.guesses[0].guess.length;
        const attachment = await buildKeyboardAttachment(
          result.guesses,
          wordLength,
          {
            maxAttempts: result.attempts,
            appearance: await getWordleTheme(btn.guildId),
          },
        );
        await btn.editReply({
          content: '',
          files: [attachment],
          attachments: [],
          components: [buildTermoActionRow()],
        });
      }
    } catch (error) {
      logger.error('Termo: failed to handle button interaction:', error);
      reportError(error, {
        origin: 'TermoButtonsHandler',
        logLevel: 'error',
      });
      await btn
        .editReply({
          content: '❌ Não foi possível carregar seus dados do Terminhos.',
        })
        .catch(() => {});
    }
  }
}
