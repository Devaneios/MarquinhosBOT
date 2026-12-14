import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import { MarquinhosApiService } from '@marquinhos/services/marquinhosApi';
import { logger } from '@marquinhos/utils/logger';
import { Listener } from '@sapphire/framework';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  Events,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type ThreadChannel,
} from 'discord.js';

type Subscribers = Pick<MarquinhosApiService, 'threadSubscribers'>;

/** Only new public threads qualify. A failed lookup never authorizes a public ping. */
export async function notifySubscribers(
  thread: ThreadChannel,
  newlyCreated: boolean,
  api: Subscribers,
) {
  if (
    !newlyCreated ||
    thread.type === ChannelType.PrivateThread ||
    !thread.parentId ||
    !isDevelopmentChannelAllowed({
      guildId: thread.guildId,
      channelId: thread.id,
      channel: thread,
    })
  )
    return;
  const subscribers = await api.threadSubscribers(
    thread.guildId,
    thread.parentId,
  );
  for (const { userId, mode } of subscribers) {
    try {
      const member = await thread.guild.members.fetch({
        user: userId,
        force: true,
      });
      if (!thread.permissionsFor(member)?.has(PermissionFlagsBits.ViewChannel))
        continue;
      if (mode !== 'mention') {
        try {
          await member.send({
            embeds: [
              new EmbedBuilder()
                .setColor(0x5865f2)
                .setTitle(thread.name)
                .setURL(thread.url)
                .setDescription(`🧵 Novo tópico em <#${thread.parentId}>`)
                .setFooter({ text: thread.guild.name }),
            ],
            components: [
              new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder()
                  .setLabel('Abrir tópico')
                  .setStyle(ButtonStyle.Link)
                  .setURL(thread.url),
                new ButtonBuilder()
                  .setLabel('Parar de acompanhar o canal')
                  .setStyle(ButtonStyle.Secondary)
                  .setCustomId(
                    `topics:stop:${thread.guildId}:${thread.parentId}`,
                  ),
              ),
            ],
            allowedMentions: { parse: [] },
          });
          continue;
        } catch (error) {
          if (
            mode !== 'fallback' ||
            !(error instanceof Error) ||
            !('code' in error) ||
            error.code !== RESTJSONErrorCodes.CannotSendMessagesToThisUser
          )
            throw error;
        }
      }
      await thread.send({
        content: `<@${userId}>, novo tópico em <#${thread.parentId}>.`,
        allowedMentions: { users: [userId], parse: [] },
      });
    } catch (error) {
      logger.warn(`Falha ao avisar inscrito no tópico ${thread.id}`, error);
    }
  }
}

export class ThreadCreateListener extends Listener<typeof Events.ThreadCreate> {
  constructor(context: Listener.LoaderContext) {
    super(context, { event: Events.ThreadCreate });
  }
  override async run(thread: ThreadChannel, newlyCreated: boolean) {
    await notifySubscribers(
      thread,
      newlyCreated,
      MarquinhosApiService.getInstance(),
    );
  }
}
