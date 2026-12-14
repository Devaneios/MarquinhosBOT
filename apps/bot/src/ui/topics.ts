import { alertMode } from '@marquinhos/contracts/http/routes/threadSubscriptions';
import { MarquinhosApiService } from '@marquinhos/services/marquinhosApi';
import { logger } from '@marquinhos/utils/logger';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  EmbedBuilder,
  LabelBuilder,
  ModalBuilder,
  RadioGroupBuilder,
  RadioGroupOptionBuilder,
  StringSelectMenuBuilder,
  type ChatInputCommandInteraction,
  type Guild,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
} from 'discord.js';

const api = MarquinhosApiService.getInstance();
type Preferences = Awaited<ReturnType<typeof api.threadSubscriptions>>;
type Mode = Preferences[number]['mode'];
const labels = {
  fallback: 'DM com menção se a DM estiver fechada',
  dm: 'Somente DM',
  mention: 'Menção no tópico',
};
export const parentTypes = [
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
  ChannelType.GuildForum,
  ChannelType.GuildMedia,
] as const;

/** Preselects only the current channel when opened via the shortcut. */
export function topicModal(channelId?: string, mode: Mode = 'fallback') {
  const channels = new ChannelSelectMenuBuilder()
    .setCustomId('channels')
    .setChannelTypes(...parentTypes)
    .setMinValues(1)
    .setMaxValues(25)
    .setRequired(true);
  if (channelId) channels.setDefaultChannels(channelId);
  return new ModalBuilder()
    .setTitle('Alertas de novos tópicos')
    .setCustomId('topics:save')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Canais')
        .setDescription(
          'A escolha abaixo vale apenas para os canais selecionados.',
        )
        .setChannelSelectMenuComponent(channels),
      new LabelBuilder()
        .setLabel('Como deseja ser avisado?')
        .setRadioGroupComponent(
          new RadioGroupBuilder()
            .setCustomId('mode')
            .setRequired(true)
            .addOptions(
              ...alertMode.options.map((value) =>
                new RadioGroupOptionBuilder()
                  .setLabel(labels[value])
                  .setValue(value)
                  .setDefault(mode === value),
              ),
            ),
        ),
    );
}

const button = (id: string, label: string, style = ButtonStyle.Secondary) =>
  new ButtonBuilder()
    .setCustomId(`topics:${id}`)
    .setLabel(label)
    .setStyle(style);

/** Renders one page of the caller's private settings, including deleted channels for removal. */
export function topicPanel(
  guild: Guild,
  current: string,
  prefs: Preferences,
  requested = 0,
  removing = false,
) {
  const pages = Math.max(1, Math.ceil(prefs.length / 20));
  const page = Math.min(requested, pages - 1);
  const visible = prefs.slice(page * 20, page * 20 + 20);
  const channelName = (id: string) => guild.channels.cache.get(id)?.name;
  const embed = new EmbedBuilder()
    .setTitle('🔔 Meus alertas de tópicos')
    .setColor(0x5865f2)
    .setDescription(
      prefs.length
        ? 'Escolha um ou mais canais para adicionar ou alterar o alerta. Os demais continuam como estão.'
        : 'Você ainda não acompanha nenhum canal. Escolha onde quer receber avisos de novos tópicos públicos.',
    )
    .setFooter({
      text: `${guild.name} • ${prefs.length} inscrições • Página ${page + 1}/${
        pages
      }`,
    });
  for (const mode of alertMode.options) {
    const value = visible
      .filter((p) => p.mode === mode)
      .map((p) =>
        channelName(p.channelId)
          ? `<#${p.channelId}>`
          : `Canal indisponível (${p.channelId})`,
      )
      .join(' • ');
    if (value) embed.addFields({ name: labels[mode], value });
  }
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button('edit', 'Adicionar ou editar', ButtonStyle.Primary),
  );
  const channel = guild.channels.cache.get(current);
  const existing = prefs.find((p) => p.channelId === current);
  if (channel && parentTypes.some((type) => type === channel.type))
    row.addComponents(
      button(
        `here:${existing?.mode ?? 'fallback'}`,
        existing ? 'Editar este canal' : 'Acompanhar este canal',
      ),
    );
  if (prefs.length)
    row.addComponents(
      removing
        ? button(`page:${page}`, 'Cancelar')
        : button(`remove:${page}`, 'Remover', ButtonStyle.Danger),
    );
  if (pages > 1)
    row.addComponents(
      button(`page:${Math.max(0, page - 1)}`, 'Anterior').setDisabled(!page),
      button(`page:${page + 1}`, 'Próxima').setDisabled(page === pages - 1),
    );
  const components: Array<
    ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>
  > = [row];
  if (removing && visible.length)
    components.push(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`topics:delete:${page}`)
          .setPlaceholder('Selecione para remover imediatamente')
          .setMaxValues(visible.length)
          .addOptions(
            visible.map(({ channelId, mode }) => ({
              value: channelId,
              label: channelName(channelId) ?? channelId,
              description: labels[mode],
            })),
          ),
      ),
    );
  return { embeds: [embed], components };
}

type PanelInteraction =
  | ChatInputCommandInteraction<'cached'>
  | MessageComponentInteraction<'cached'>
  | ModalSubmitInteraction<'cached'>;
/** Refreshes an acknowledged private panel, applying changes only to the interaction author. */
export async function showTopics(
  i: PanelInteraction,
  page = 0,
  removing = false,
  change?: { mode: Mode | null; channelIds: string[] },
) {
  try {
    const prefs = await api.threadSubscriptions({
      guildId: i.guildId,
      userId: i.user.id,
      change,
    });
    await i.editReply({
      ...topicPanel(i.guild, i.channelId ?? '', prefs, page, removing),
      content: change
        ? change.mode
          ? '✅ Alertas atualizados.'
          : '✅ Inscrições removidas.'
        : null,
    });
  } catch (error) {
    logger.error('Falha ao atualizar alertas de tópicos', error);
    await i.editReply({
      content:
        'Não consegui confirmar as inscrições. Use /topicos para conferir.',
      components: [],
      embeds: [],
    });
  }
}
