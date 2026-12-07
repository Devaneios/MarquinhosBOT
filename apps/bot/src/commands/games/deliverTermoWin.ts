import type { WordleAnnouncementDelivery } from '@marquinhos/contracts/wordle';
import type { MarquinhosApiService } from '@marquinhos/services/marquinhosApi';
import { logger } from '@marquinhos/utils/logger';
import type {
  APIEmbed,
  Client,
  GuildTextBasedChannel,
  MessageEditOptions,
} from 'discord.js';
import {
  ACHIEVEMENT_ATTACHMENT_NAME,
  ACHIEVEMENT_EMBED_FOOTER,
  announceTermoWin,
  buildTermoAchievementEmbed,
} from './announceTermoWin';

type DeliveryApi = Pick<
  MarquinhosApiService,
  | 'claimWordleAnnouncementDelivery'
  | 'completeWordleAnnouncementDelivery'
  | 'releaseWordleAnnouncementDelivery'
>;
interface DeliveryTransport {
  send: (delivery: WordleAnnouncementDelivery) => Promise<{ id: string }>;
  update: (
    messageId: string,
    delivery: WordleAnnouncementDelivery,
  ) => Promise<void>;
  recover: (delivery: WordleAnnouncementDelivery) => Promise<string | null>;
}
interface RecoveryMessage {
  id: string;
  authorId: string;
  nonce: string | number | null;
  createdTimestamp: number;
}

/** Locates a prior send positively; a bounded/inconclusive scan never authorizes another send. */
export async function recoverTermoWinMessage(
  delivery: Pick<WordleAnnouncementDelivery, 'nonce' | 'createdAt'>,
  botUserId: string,
  fetchPage: (before?: string) => Promise<RecoveryMessage[]>,
): Promise<string | null> {
  let before: string | undefined;
  for (let page = 0; page < 10; page++) {
    const messages = await fetchPage(before);
    const match = messages.find(
      (message) =>
        message.authorId === botUserId &&
        message.nonce !== null &&
        String(message.nonce) === delivery.nonce,
    );
    if (match) return match.id;
    const oldest = messages.reduce<RecoveryMessage | undefined>(
      (current, message) =>
        !current || message.createdTimestamp <= current.createdTimestamp
          ? message
          : current,
      undefined,
    );
    if (
      !oldest ||
      oldest.createdTimestamp < delivery.createdAt ||
      oldest.id === before ||
      messages.length < 100
    )
      break;
    before = oldest.id;
  }
  return null;
}

/** Replaces only this feature's embed/file. Omitted content/components stay unchanged in Discord. */
export function buildTermoAchievementEdit(
  original: {
    embeds: readonly APIEmbed[];
    attachments: readonly { id: string; name: string }[];
  },
  content: Awaited<ReturnType<typeof buildTermoAchievementEmbed>> | null,
): MessageEditOptions {
  return {
    embeds: [
      ...original.embeds.filter(
        (embed) => embed.footer?.text !== ACHIEVEMENT_EMBED_FOOTER,
      ),
      ...(content ? [content.embed] : []),
    ],
    attachments: original.attachments
      .filter((file) => file.name !== ACHIEVEMENT_ATTACHMENT_NAME)
      .map(({ id }) => ({ id })),
    files: content?.files ?? [],
    allowedMentions: { parse: [] },
  };
}

function isDiscordMissing(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 10008
  );
}
function isDefiniteRejection(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}
class DestinationUnavailable extends Error {}

/** Claims before every write, acknowledges its exact snapshot, and never repeats an uncertain send. */
export async function deliverTermoWin({
  api,
  guildId,
  userId,
  wordDate,
  channelId,
  transport,
}: {
  api: DeliveryApi;
  guildId: string;
  userId: string;
  wordDate: string;
  channelId: string;
  transport: DeliveryTransport;
}): Promise<boolean> {
  const delivery = (
    await api.claimWordleAnnouncementDelivery({
      guildId,
      userId,
      wordDate,
      channelId,
    })
  ).data.delivery;
  if (!delivery) return false;
  const identity = {
    guildId,
    userId,
    wordDate,
    claimToken: delivery.claimToken,
  };
  let outcome: 'retry' | 'uncertain' | 'missing' = delivery.messageId
    ? 'retry'
    : 'uncertain';
  try {
    let messageId = delivery.messageId;
    if (!messageId && delivery.recoveryRequired) {
      messageId = await transport.recover(delivery);
      if (!messageId) {
        logger.warn(
          'Terminhos: original win could not be positively recovered; refusing duplicate send',
          { guildId, userId, wordDate, channelId: delivery.channelId },
        );
        await api.releaseWordleAnnouncementDelivery({
          ...identity,
          outcome: 'uncertain',
        });
        return false;
      }
    }
    if (messageId) {
      try {
        await transport.update(messageId, delivery);
      } catch (error) {
        if (isDiscordMissing(error)) outcome = 'missing';
        throw error;
      }
    } else {
      try {
        messageId = (await transport.send(delivery)).id;
      } catch (error) {
        if (
          error instanceof DestinationUnavailable ||
          isDefiniteRejection(error)
        )
          outcome = 'retry';
        throw error;
      }
    }
    // After a successful initial send an acknowledgement failure is ambiguous too.
    if (!delivery.messageId) outcome = 'uncertain';
    const confirmed = await api.completeWordleAnnouncementDelivery({
      ...identity,
      messageId,
      revision: delivery.revision,
    });
    if (!confirmed.data.completed)
      throw new Error('Win delivery claim expired before acknowledgement');
    return true;
  } catch (error) {
    logger.warn('Terminhos: win delivery remains incomplete', {
      guildId,
      userId,
      wordDate,
      outcome,
      error,
    });
    try {
      await api.releaseWordleAnnouncementDelivery({ ...identity, outcome });
    } catch (releaseError) {
      logger.warn('Terminhos: failed releasing win delivery claim', {
        guildId,
        userId,
        wordDate,
        error: releaseError,
      });
    }
    return false;
  }
}

/** Discord adapter resolves the snapshot destination, preserving it across configuration changes. */
export async function deliverTermoWinToDiscord({
  client,
  api,
  guildId,
  userId,
  wordDate,
  channelId,
  name,
  showPlayButton = false,
}: {
  client: Client;
  api: DeliveryApi;
  guildId: string;
  userId: string;
  wordDate: string;
  channelId: string;
  name: string;
  showPlayButton?: boolean;
}): Promise<boolean> {
  async function channelFor(
    delivery: WordleAnnouncementDelivery,
  ): Promise<GuildTextBasedChannel> {
    const channel = await client.channels.fetch(delivery.channelId);
    if (
      !channel ||
      !channel.isTextBased() ||
      channel.isDMBased() ||
      channel.guildId !== guildId
    )
      throw new DestinationUnavailable('Win delivery channel is unavailable');
    return channel;
  }
  return deliverTermoWin({
    api,
    guildId,
    userId,
    wordDate,
    channelId,
    transport: {
      send: async (delivery) =>
        announceTermoWin(client, await channelFor(delivery), name, delivery, {
          showPlayButton,
          achievements: delivery.achievements,
          nonce: delivery.nonce,
        }),
      update: async (messageId, delivery) => {
        const channel = await channelFor(delivery);
        const message = await channel.messages.fetch(messageId);
        if (message.author.id !== client.user?.id)
          throw new Error('Win delivery original belongs to another author');
        const content =
          delivery.achievements.length > 0
            ? await buildTermoAchievementEmbed(
                client,
                name,
                delivery.achievements,
              )
            : null;
        await message.edit(
          buildTermoAchievementEdit(
            {
              embeds: message.embeds.map((embed) => embed.toJSON()),
              attachments: [...message.attachments.values()],
            },
            content,
          ),
        );
      },
      recover: async (delivery) => {
        const channel = await channelFor(delivery);
        if (!client.user)
          throw new Error('Win recovery requires authenticated bot identity');
        return recoverTermoWinMessage(
          delivery,
          client.user.id,
          async (before) => {
            const page = await channel.messages.fetch({
              limit: 100,
              ...(before ? { before } : {}),
            });
            return [...page.values()].map((message) => ({
              id: message.id,
              authorId: message.author.id,
              nonce: message.nonce,
              createdTimestamp: message.createdTimestamp,
            }));
          },
        );
      },
    },
  });
}
