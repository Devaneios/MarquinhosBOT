import {
  sendTermoCrossword,
  sendTermoLeaderboard,
} from '@marquinhos/commands/games/termoClosing';
import { previousRecifeDate } from '@marquinhos/commands/games/termoDate';
import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import { sendNytWordleAnnouncement } from '@marquinhos/services/wordle/nytWordle';
import { getWordleConfig } from '@marquinhos/services/wordle/wordleApi';
import { gameChannelPermissions } from '@marquinhos/ui/gameChannels';
import { logger } from '@marquinhos/utils/logger';
import { ChannelType, type Guild } from 'discord.js';

const nytResult = {
  sent: 'Publicado no canal configurado.',
  disabled: 'Configure o canal em /admin termo canal.',
  unavailable: 'Canal indisponível ou sem permissão para publicar.',
  blocked: 'Canal fora do ambiente de teste.',
  expired: 'O dia mudou. Execute novamente.',
  changed: 'O canal mudou durante o envio. Execute novamente.',
  reserved:
    'Envio já reservado. Confira o canal antes de usar reenviar-wordle.',
  rejected: 'O Discord recusou o envio. Confira as permissões do canal.',
  uncertain:
    'Não consegui confirmar o envio. Confira o canal antes de repetir.',
};
const result = {
  sent: 'publicado',
  empty: 'sem dados',
  failed: 'falha no envio',
};

/** Publish only the last closed day, without rotating the current game. */
export async function announceYesterday(
  guild: Guild,
  game: 'termo' | 'nyt' | 'ambos',
  resend: boolean,
) {
  const date = previousRecifeDate();
  const guildId = guild.id;
  async function publish(nyt: boolean) {
    try {
      if (nyt)
        return nytResult[
          await sendNytWordleAnnouncement(guild, date, { resend })
        ];
      const { data } = await getWordleConfig(guildId, true);
      const id = data.channelId;
      if (!id) return 'Configure o canal em /admin termo canal.';
      if (!isDevelopmentChannelAllowed({ guildId, channelId: id }))
        return 'Canal fora do ambiente de teste.';
      const channel = await guild.channels.fetch(id);
      if (
        channel?.type !== ChannelType.GuildText ||
        !channel.permissionsFor(guild.client.user)?.has(gameChannelPermissions)
      )
        return 'Canal indisponível ou sem permissão para publicar.';
      if (date !== previousRecifeDate())
        return 'O dia mudou. Execute novamente.';

      const crossword = await sendTermoCrossword(
        guild.client,
        guildId,
        channel,
        date,
      );
      const ranking = await sendTermoLeaderboard(
        guild.client,
        guildId,
        channel,
        date,
      );
      return `<#${id}> · Terminhos cruzados: ${result[crossword]} · Ranking: ${result[ranking]}`;
    } catch (error) {
      logger.warn(
        `Manual announcement failed for ${guildId} (${nyt ? 'nyt' : 'termo'})`,
        error,
      );
      return 'Não consegui confirmar o envio. Confira o canal antes de repetir.';
    }
  }
  const lines = [`**Resultados de ${date.split('-').reverse().join('/')}**`];
  if (game !== 'nyt') lines.push(`Terminhos · ${await publish(false)}`);
  if (game !== 'termo') lines.push(`Wordle · ${await publish(true)}`);
  return lines.join('\n');
}
