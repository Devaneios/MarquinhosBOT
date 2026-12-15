import type { GameId } from '@marquinhos/contracts/activity/gameId';
import type { MarquinhosApiService } from '@marquinhos/services/marquinhosApi';
import { logger } from '@marquinhos/utils/logger';
import {
  ChannelType,
  Events,
  GatewayDispatchEvents,
  GatewayOpcodes,
  PermissionFlagsBits,
  Routes,
  type Client,
  type Guild,
} from 'discord.js';
import { z } from 'zod';
import { trackReadyInterval } from './readySchedulers';

const labels: Record<GameId, string> = {
  slots: 'Caça-níqueis',
  blackjack: 'Blackjack',
  pong: 'Ponguinhos',
  wordle: 'Terminhos',
  cards: 'Truco',
  'tic-tac-toe': 'Jogo da velha',
  'connect-four': 'Conecta 4',
  hangman: 'Forca',
  battleship: 'Batalha naval',
  checkers: 'Damas',
  'rock-paper-scissors': 'Pedra, papel e tesoura',
  'wordle-race': 'Terminhos multiplayer',
  'minesweeper-versus': 'Campo minado',
  'trivia-quiz': 'Quiz',
  'dominoes-block': 'Dominó',
  'word-search-race': 'Caça-palavras',
  'bingo-speed': 'Bingo',
  'tower-unstable': 'Torre',
  'boggle-word-race': 'Corrida de palavras',
  'word-chain': 'Corrente de palavras',
  'snake-game': 'Snake',
};
const prefix = '🎮 Marquinhos · ';
type Api = Pick<MarquinhosApiService, 'getVoicePresence'>;

const channelInfo = z.object({
  t: z.literal(GatewayDispatchEvents.ChannelInfo),
  d: z.object({
    guild_id: z.string(),
    channels: z.array(
      z.object({ id: z.string(), status: z.string().nullish() }),
    ),
  }),
});

function currentStatuses(guild: Guild) {
  return new Promise<Map<string, string | null>>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      guild.client.off(Events.Raw, receive);
    };
    function receive(raw: unknown) {
      const packet = channelInfo.safeParse(raw).data;
      if (packet?.d.guild_id !== guild.id) return;
      done();
      resolve(new Map(packet.d.channels.map((c) => [c.id, c.status ?? null])));
    }
    const timer = setTimeout(() => {
      done();
      reject(new Error('Discord channel info timeout'));
    }, 5000);
    guild.client.on(Events.Raw, receive);
    try {
      guild.shard.send({
        op: GatewayOpcodes.RequestChannelInfo,
        d: { guild_id: guild.id, fields: ['status'] },
      });
    } catch (error) {
      done();
      reject(error);
    }
  });
}

/** Only edits voice statuses this scheduler owns, including its reserved format after restart. */
export class ActivityVoice {
  private readonly previous = new Map<string, Map<string, string>>();
  constructor(private readonly api: Api) {}

  /** Reads current Discord text before writing. A missing snapshot leaves the channel untouched. */
  async refresh(guild: Guild) {
    const channels = [...guild.channels.cache.values()].filter((c) => {
      if (c.type !== ChannelType.GuildVoice) return false;
      const permissions = c.permissionsFor(guild.client.user);
      return (
        permissions?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SetVoiceChannelStatus,
        ]) &&
        (guild.members.me?.voice.channelId === c.id ||
          permissions.has(PermissionFlagsBits.ManageChannels))
      );
    });
    if (!channels.length) return;
    const before = this.previous.get(guild.id);
    const { data } = await this.api.getVoicePresence(
      guild.id,
      channels.map((c) => c.id),
    );
    if (before && !before.size && !data.length) return;
    const desired = new Map(
      data.map(({ channelId, games }) => [
        channelId,
        prefix +
          games
            .sort((a, b) => b.count - a.count || a.game.localeCompare(b.game))
            .map(({ game, count }) => `${labels[game]} (${count})`)
            .join(' · '),
      ]),
    );
    const current = await currentStatuses(guild);
    const owned = new Map(before);
    this.previous.set(guild.id, owned);
    for (const { id } of channels) {
      if (!current.has(id)) continue;
      const status = current.get(id) ?? null;
      const next = desired.get(id) ?? null;
      const recovered =
        !before &&
        status?.startsWith(prefix) &&
        status
          .slice(prefix.length)
          .split(' · ')
          .every((part) =>
            Object.values(labels).some(
              (label) =>
                part.startsWith(`${label} (`) &&
                /^\(\d+\)$/.test(part.slice(label.length + 1)),
            ),
          );
      if (status && status !== before?.get(id) && !recovered) {
        owned.delete(id);
        continue;
      }
      if (status !== next) {
        try {
          await guild.client.rest.put(Routes.channelVoiceStatus(id), {
            body: { status: next },
          });
        } catch (error) {
          logger.warn('Could not update Activity voice status', error);
          continue;
        }
      }
      if (next) owned.set(id, next);
      else owned.delete(id);
    }
  }
}

/** Polls opted-in totals without joining voice or publishing chat messages. */
export function startActivityVoice(client: Client<true>, api: Api) {
  const voice = new ActivityVoice(api);
  let busy = false;
  async function tick() {
    if (busy || !client.isReady()) return;
    busy = true;
    try {
      for (const guild of client.guilds.cache.values()) {
        try {
          await voice.refresh(guild);
        } catch (error) {
          logger.warn('Activity voice status unavailable', error);
        }
      }
    } finally {
      busy = false;
    }
  }
  void tick();
  trackReadyInterval(() => void tick(), 15000);
}
