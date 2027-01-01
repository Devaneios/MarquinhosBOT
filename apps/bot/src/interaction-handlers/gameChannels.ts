import { HttpError } from '@marquinhos/api-client/bot';
import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import { setWordleConfig } from '@marquinhos/services/wordle/wordleApi';
import {
  gameChannelPermissions,
  gameChannelsId,
} from '@marquinhos/ui/gameChannels';
import { logger } from '@marquinhos/utils/logger';
import {
  InteractionHandler,
  InteractionHandlerTypes,
} from '@sapphire/framework';
import {
  ChannelType,
  MessageFlags,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
} from 'discord.js';

export class GameChannelsHandler extends InteractionHandler {
  constructor(ctx: InteractionHandler.LoaderContext) {
    super(ctx, { interactionHandlerType: InteractionHandlerTypes.ModalSubmit });
  }
  override parse(i: ModalSubmitInteraction) {
    return i.customId.startsWith(`${gameChannelsId  }:`) &&
      isDevelopmentChannelAllowed(i)
      ? this.some()
      : this.none();
  }
  override async run(i: ModalSubmitInteraction) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (
      !i.inCachedGuild() ||
      !i.memberPermissions.has(PermissionFlagsBits.Administrator)
    )
      return i.editReply('Somente administradores podem configurar os canais.');
    try {
      const selected = (id: string) =>
        i.fields.getSelectedChannels(id)?.firstKey() ?? null;
      const termo = selected('termo'),
        nyt = selected('nyt');
      for (const id of new Set([termo, nyt])) {
        if (!id) continue;
        const channel = i.guild.channels.cache.get(id);
        if (
          channel?.type !== ChannelType.GuildText ||
          !channel.permissionsFor(i.client.user)?.has(gameChannelPermissions)
        )
          return i.editReply(
            'Preciso ver o canal, enviar mensagens, inserir links e anexar arquivos em cada canal selecionado.',
          );
      }
      const [, , previousTermo, previousNyt] = i.customId.split(':');
      await setWordleConfig(i.guildId, termo, nyt, {
        channelId: previousTermo || null,
        nytChannelId: previousNyt || null,
      });
      const show = (id: string | null) => (id ? `<#${id}>` : 'desativado');
      return i.editReply(
        `Terminhos · ${show(termo)}\nWordle do NYTimes · ${show(nyt)}`,
      );
    } catch (error) {
      if (error instanceof HttpError && error.response?.status === 409)
        return i.editReply(
          'Os canais foram alterados enquanto o formulário estava aberto. Abra /admin termo canal novamente.',
        );
      logger.warn('admin termo canal: save failed', error);
      return i.editReply(
        'Não consegui confirmar a configuração. Confira os canais em /admin termo canal.',
      );
    }
  }
}
