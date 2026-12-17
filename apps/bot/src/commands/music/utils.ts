import { logger } from '@marquinhos/utils/logger';
import { QueryType, useMainPlayer, useQueue } from 'discord-player';
import {
  GuildVoiceChannelResolvable,
  InteractionEditReplyOptions,
  MessagePayload,
  SendableChannels,
} from 'discord.js';

export interface PlayQueueMetadata {
  interactionChannel: SendableChannels;
  voiceChannel: GuildVoiceChannelResolvable;
  addedBy: string;
}

export const handlePlay = async (
  query: string,
  guildId: string,
  interactionChannel: SendableChannels,
  voiceChannel: GuildVoiceChannelResolvable,
  addedBy: string,
  playOnTop = false,
  position?: number,
): Promise<string | MessagePayload | InteractionEditReplyOptions> => {
  try {
    const player = useMainPlayer();
    const queue = useQueue(guildId);

    const searchResult = await player.search(query, {
      searchEngine: QueryType.SPOTIFY_SONG,
    });
    if (!searchResult.hasTracks()) {
      return 'Nenhuma música encontrada!';
    }

    if (queue && playOnTop) {
      const track = searchResult.tracks[0];
      const targetIndex =
        position !== undefined && Number.isFinite(position)
          ? Math.min(Math.max(0, Math.floor(position) - 1), queue.size)
          : 0;
      queue.insertTrack(track, targetIndex);

      return targetIndex === 0
        ? 'Música adicionada ao topo da fila'
        : `Música adicionada na posição ${targetIndex + 1} da fila`;
    } else {
      await player.play<PlayQueueMetadata>(voiceChannel, searchResult, {
        nodeOptions: {
          metadata: {
            interactionChannel,
            voiceChannel,
            addedBy,
          },
          leaveOnEnd: true,
          leaveOnEndCooldown: 15000,
          leaveOnEmpty: true,
          leaveOnEmptyCooldown: 60000,
          volume: 20,
        },
      });

      return 'Música adicionada a fila';
    }
  } catch (error) {
    logger.error(error);
    return 'Ocorreu um erro inesperado';
  }
};
