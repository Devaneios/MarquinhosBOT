import { type PlayQueueMetadata } from '@marquinhos/commands/music/utils';
import { env } from '@marquinhos/config/environment';
import { baseEmbed } from '@marquinhos/utils/discord';
import { safeExecute } from '@marquinhos/utils/errorHandling';
import { logger } from '@marquinhos/utils/logger';
import { SapphireClient } from '@sapphire/framework';
import { GuildQueue, Player, Track } from 'discord-player';
import { DeezerExtractor, NodeDecryptor } from 'discord-player-deezer';

const MAX_TIMEOUT_MS = 2_147_483_647;

export async function initializePlayer(client: SapphireClient) {
  const player = new Player(client, {
    skipFFmpeg: true,
  });
  const guildTimers = new Map<string, NodeJS.Timeout>();

  const clearGuildTimer = (guildId: string) => {
    const existing = guildTimers.get(guildId);
    if (existing) {
      clearTimeout(existing);
      guildTimers.delete(guildId);
    }
  };

  const handlePlayStart = async (
    queue: GuildQueue<PlayQueueMetadata>,
    track: Track,
  ) => {
    const { interactionChannel, addedBy } = queue.metadata;
    const guildId = queue.guild.id;

    clearGuildTimer(guildId);

    const playerEmbed = baseEmbed(player.client)
      .setTitle('Tocando agora')
      .setDescription(`[${track.title}](${track.url})`)
      .addFields(
        {
          name: 'Autor',
          value: track.author,
          inline: true,
        },
        {
          name: 'Duração',
          value: track.duration,
          inline: true,
        },
        {
          name: 'Adicionado por',
          value: `<@${track.requestedBy?.id ?? addedBy}>`,
        },
      )
      .setThumbnail(track.thumbnail);

    const sent = await interactionChannel.send({ embeds: [playerEmbed] });
    if (track.durationMS > 0 && track.durationMS <= MAX_TIMEOUT_MS) {
      const timer = setTimeout(() => {
        guildTimers.delete(guildId);
        void sent.delete().catch(() => {});
      }, track.durationMS);
      guildTimers.set(guildId, timer);
    }
  };

  player.events.on(
    'playerStart',
    (queue: GuildQueue<PlayQueueMetadata>, track: Track) =>
      safeExecute(handlePlayStart.bind(null, queue, track))(),
  );

  player.events.on('playerFinish', (queue: GuildQueue<PlayQueueMetadata>) =>
    clearGuildTimer(queue.guild.id),
  );
  player.events.on('emptyQueue', (queue: GuildQueue<PlayQueueMetadata>) =>
    clearGuildTimer(queue.guild.id),
  );

  player.events.on(
    'playerError',
    (queue: GuildQueue<PlayQueueMetadata>, error: Error) => {
      logger.error(`Error in player: ${error.message}`);
      const { interactionChannel } = queue.metadata;
      void interactionChannel
        ?.send('❌ Não foi possível reproduzir esta faixa. Tente novamente.')
        .catch((sendErr) =>
          logger.warn('Failed to send playerError message:', sendErr),
        );
    },
  );

  player.events.on(
    'audioTrackAdd',
    (queue: GuildQueue<PlayQueueMetadata>, track: Track) => {
      const { interactionChannel, addedBy } = queue.metadata;

      if (queue.size > 0) {
        const playerEmbed = baseEmbed(player.client)
          .setTitle('Adicionada a fila')
          .setDescription(`[${track.title}](${track.url})`)
          .addFields(
            {
              name: 'Autor',
              value: track.author,
              inline: true,
            },
            {
              name: 'Duração',
              value: track.duration,
              inline: true,
            },
            {
              name: 'Adicionado por',
              value: `<@${track.requestedBy?.id ?? addedBy}>`,
            },
          )
          .setThumbnail(track.thumbnail);

        void interactionChannel
          ?.send({
            embeds: [playerEmbed],
          })
          .catch((sendErr) =>
            logger.warn('Failed to send audioTrackAdd message:', sendErr),
          );
      }
    },
  );

  if (env.DEEZER_ARL_COOKIE) {
    await player.extractors.register(DeezerExtractor, {
      decryptionKey: env.MARQUINHOS_DECRYPTION_KEY,
      arl: env.DEEZER_ARL_COOKIE,
      decryptor: NodeDecryptor,
    });
  } else {
    logger.warn(
      'Deezer extractor não registrado: DEEZER_ARL_COOKIE não configurado.',
    );
  }
}
