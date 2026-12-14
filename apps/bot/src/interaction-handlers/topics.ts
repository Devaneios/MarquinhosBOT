import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import { alertMode } from '@marquinhos/contracts/http/routes/threadSubscriptions';
import { MarquinhosApiService } from '@marquinhos/services/marquinhosApi';
import { parentTypes, showTopics, topicModal } from '@marquinhos/ui/topics';
import { logger } from '@marquinhos/utils/logger';
import {
  InteractionHandler,
  InteractionHandlerTypes,
} from '@sapphire/framework';
import {
  type ButtonInteraction,
  MessageFlags,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
  type StringSelectMenuInteraction,
} from 'discord.js';

export class TopicPanelHandler extends InteractionHandler {
  constructor(ctx: InteractionHandler.LoaderContext) {
    super(ctx, {
      interactionHandlerType: InteractionHandlerTypes.MessageComponent,
    });
  }
  override parse(i: ButtonInteraction | StringSelectMenuInteraction) {
    if (i.isButton() && !i.inGuild() && i.customId.startsWith('topics:stop:')) {
      const [, , guildId, channelId] = i.customId.split(':');
      return isDevelopmentChannelAllowed({ guildId, channelId })
        ? this.some()
        : this.none();
    }
    return i.customId.startsWith('topics:') && isDevelopmentChannelAllowed(i)
      ? this.some()
      : this.none();
  }
  override async run(i: ButtonInteraction | StringSelectMenuInteraction) {
    if (i.isButton() && !i.inGuild()) {
      const [, , guildId, channelId] = i.customId.split(':');
      await i.deferUpdate();
      try {
        await MarquinhosApiService.getInstance().threadSubscriptions({
          guildId,
          userId: i.user.id,
          change: { channelIds: [channelId], mode: null },
        });
        return await i.editReply({
          content: '✅ Você parou de acompanhar este canal.',
          components: [],
        });
      } catch (error) {
        logger.warn('Falha ao cancelar alertas por DM', error);
        return i.followUp(
          'Não consegui confirmar o cancelamento. Confira em /topicos no servidor.',
        );
      }
    }
    if (!i.inCachedGuild()) return;
    const [, action, arg] = i.customId.split(':');
    if (action === 'edit') return i.showModal(topicModal());
    if (action === 'here')
      return i.showModal(topicModal(i.channelId, alertMode.parse(arg)));
    await i.deferUpdate();
    if (action === 'delete' && i.isStringSelectMenu())
      return showTopics(i, Number(arg), false, {
        channelIds: i.values,
        mode: null,
      });
    return showTopics(i, Number(arg), action === 'remove');
  }
}

export class TopicModalHandler extends InteractionHandler {
  constructor(ctx: InteractionHandler.LoaderContext) {
    super(ctx, { interactionHandlerType: InteractionHandlerTypes.ModalSubmit });
  }
  override parse(i: ModalSubmitInteraction) {
    return i.customId === 'topics:save' && isDevelopmentChannelAllowed(i)
      ? this.some()
      : this.none();
  }
  override async run(i: ModalSubmitInteraction) {
    if (!i.inCachedGuild() || !i.isFromMessage()) return;
    const channelIds = [
      ...i.fields.getSelectedChannels('channels', true).keys(),
    ];
    const mode = alertMode.parse(i.fields.getRadioGroup('mode', true));
    const invalid = channelIds.some((channelId) => {
      const channel = i.guild.channels.cache.get(channelId);
      return (
        !channel ||
        !parentTypes.some((t) => t === channel.type) ||
        !channel.viewable ||
        !channel
          .permissionsFor(i.member)
          ?.has(PermissionFlagsBits.ViewChannel) ||
        !isDevelopmentChannelAllowed({ guildId: i.guildId, channelId })
      );
    });
    if (invalid)
      return i.reply({
        flags: MessageFlags.Ephemeral,
        content:
          'Escolha apenas canais que você e o bot conseguem acessar. Nenhuma inscrição foi alterada.',
      });
    await i.deferUpdate();
    return showTopics(i, 0, false, { channelIds, mode });
  }
}
