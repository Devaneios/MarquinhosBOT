import {
  ChannelSelectMenuBuilder,
  ChannelType,
  LabelBuilder,
  ModalBuilder,
  PermissionFlagsBits,
} from 'discord.js';

export const gameChannelPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.AttachFiles,
];
export const gameChannelsId = 'admin:game-channels';

function selector(id: string, label: string, current?: string | null) {
  const menu = new ChannelSelectMenuBuilder()
    .setCustomId(id)
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(0)
    .setMaxValues(1)
    .setRequired(false);
  if (current) menu.setDefaultChannels(current);
  return new LabelBuilder()
    .setLabel(label)
    .setDescription('Deixe em branco para desativar os anúncios.')
    .setChannelSelectMenuComponent(menu);
}

export function gameChannelsModal(config: {
  channelId: string | null;
  nytChannelId?: string;
}) {
  return new ModalBuilder()
    .setTitle('Canais dos jogos')
    .setCustomId(
      `${gameChannelsId}:${config.channelId ?? ''}:${config.nytChannelId ?? ''}`,
    )
    .addLabelComponents(
      selector('termo', 'Terminhos', config.channelId),
      selector('nyt', 'Wordle · The New York Times', config.nytChannelId),
    );
}
