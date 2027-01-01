import { AdminCommand } from '@marquinhos/commands/admin/admin';
import { ChaosCommand } from '@marquinhos/commands/admin/chaos';
import { IaCommand } from '@marquinhos/commands/ai/ia';
import { ApiStatusCommand } from '@marquinhos/commands/dev/apistatus';
import { GamesCommand } from '@marquinhos/commands/games/games';
import { TermoCommand } from '@marquinhos/commands/games/termo';
import { TermoAchievementsCommand } from '@marquinhos/commands/games/termoAchievements';
import { TermoCompartilharCommand } from '@marquinhos/commands/games/termoCompartilhar';
import { AnomCommand } from '@marquinhos/commands/general/anom';
import { AvatarCommand } from '@marquinhos/commands/general/avatar';
import { CatCommand } from '@marquinhos/commands/general/cat';
import { CoinCommand } from '@marquinhos/commands/general/coin';
import { EsrohCommand } from '@marquinhos/commands/general/esroh';
import { HorseCommand } from '@marquinhos/commands/general/horse';
import { PingCommand } from '@marquinhos/commands/general/ping';
import { TimeCommand } from '@marquinhos/commands/general/time';
import { AudioCommand } from '@marquinhos/commands/music/audio';
import { ClearQueueCommand } from '@marquinhos/commands/music/clearQueue';
import { DisconnectCommand } from '@marquinhos/commands/music/disconnect';
import { DisconnectAllCommand } from '@marquinhos/commands/music/disconnectAll';
import { LastfmCommand } from '@marquinhos/commands/music/lastfm';
import { MoveAllCommand } from '@marquinhos/commands/music/moveAll';
import { PlayCommand } from '@marquinhos/commands/music/play';
import { PlayNextCommand } from '@marquinhos/commands/music/playNext';
import { QueueCommand } from '@marquinhos/commands/music/queue';
import { SkipCommand } from '@marquinhos/commands/music/skip';
import { CheckInCommand } from '@marquinhos/commands/social/checkIn';
import { ImportunateCommand } from '@marquinhos/commands/social/importunate';
import { LeaderboardCommand } from '@marquinhos/commands/social/leaderboard';
import { LevelCommand } from '@marquinhos/commands/social/level';
import { TopicosCommand } from '@marquinhos/commands/social/topicos';
import { isAiEnabled } from '@marquinhos/config/developmentScope';
import { GameButtonsHandler } from '@marquinhos/interaction-handlers/gameButtons';
import { GameCategorySelectHandler } from '@marquinhos/interaction-handlers/gameCategorySelect';
import { GameChannelsHandler } from '@marquinhos/interaction-handlers/gameChannels';
import { GameModalsHandler } from '@marquinhos/interaction-handlers/gameModals';
import { TermoButtonsHandler } from '@marquinhos/interaction-handlers/termoButtons';
import { TermoShareButtonHandler } from '@marquinhos/interaction-handlers/termoShareButton';
import {
  TopicModalHandler,
  TopicPanelHandler,
} from '@marquinhos/interaction-handlers/topics';
import { WordlistReviewButtonsHandler } from '@marquinhos/interaction-handlers/wordlistReviewButtons';
import { ChatInputCommandDeniedListener } from '@marquinhos/listeners/commandDenied';
import {
  AutocompleteInteractionErrorListener,
  ChatInputCommandErrorListener,
} from '@marquinhos/listeners/commandError';
import { GuildMemberAddListener } from '@marquinhos/listeners/guildMemberAdd';
import { MessageCreateListener } from '@marquinhos/listeners/messageCreate';
import { ReadyListener } from '@marquinhos/listeners/ready';
import { ThreadCreateListener } from '@marquinhos/listeners/threadCreate';
import { VoiceStateUpdateListener } from '@marquinhos/listeners/voiceStateUpdate';
import { BotNotInOtherChannelPrecondition } from '@marquinhos/preconditions/BotNotInOtherChannel';
import { CanJoinPrecondition } from '@marquinhos/preconditions/CanJoin';
import { CanSpeakPrecondition } from '@marquinhos/preconditions/CanSpeak';
import { DevelopmentChannelPrecondition } from '@marquinhos/preconditions/DevelopmentChannel';
import { UserInVoiceChannelPrecondition } from '@marquinhos/preconditions/UserInVoiceChannel';
import { container } from '@sapphire/framework';

const commands = [
  ['topicos', TopicosCommand],
  ['admin', AdminCommand],
  ['chaos', ChaosCommand],
  ['apistatus', ApiStatusCommand],
  ['ia', IaCommand],
  ['games', GamesCommand],
  ['termo', TermoCommand],
  ['termo-conquistas', TermoAchievementsCommand],
  ['termo-compartilhar', TermoCompartilharCommand],
  ['anom', AnomCommand],
  ['avatar', AvatarCommand],
  ['gato', CatCommand],
  ['moeda', CoinCommand],
  ['olavac', EsrohCommand],
  ['cavalo', HorseCommand],
  ['ping', PingCommand],
  ['horario', TimeCommand],
  ['audio', AudioCommand],
  ['limpar-fila', ClearQueueCommand],
  ['desconectar', DisconnectCommand],
  ['encerrar-chamada', DisconnectAllCommand],
  ['lastfm', LastfmCommand],
  ['mover-todos', MoveAllCommand],
  ['play', PlayCommand],
  ['adicionar-a-fila', PlayNextCommand],
  ['fila', QueueCommand],
  ['pular', SkipCommand],
  ['check-in', CheckInCommand],
  ['importunar', ImportunateCommand],
  ['leaderboard', LeaderboardCommand],
  ['level', LevelCommand],
] as const;

const interactionHandlers = [
  ['gameChannels', GameChannelsHandler],
  ['topicPanel', TopicPanelHandler],
  ['topicModal', TopicModalHandler],
  ['gameButtons', GameButtonsHandler],
  ['gameCategorySelect', GameCategorySelectHandler],
  ['gameModals', GameModalsHandler],
  ['termoButtons', TermoButtonsHandler],
  ['termoShareButton', TermoShareButtonHandler],
  ['wordlistReviewButtons', WordlistReviewButtonsHandler],
] as const;

const listeners = [
  ['threadCreate', ThreadCreateListener],
  ['chatInputCommandDenied', ChatInputCommandDeniedListener],
  ['chatInputCommandError', ChatInputCommandErrorListener],
  ['autocompleteInteractionError', AutocompleteInteractionErrorListener],
  ['guildMemberAdd', GuildMemberAddListener],
  ['messageCreate', MessageCreateListener],
  ['ready', ReadyListener],
  ['voiceStateUpdate', VoiceStateUpdateListener],
] as const;

const preconditions = [
  ['DevelopmentChannel', DevelopmentChannelPrecondition],
  ['BotNotInOtherChannel', BotNotInOtherChannelPrecondition],
  ['CanJoin', CanJoinPrecondition],
  ['CanSpeak', CanSpeakPrecondition],
  ['UserInVoiceChannel', UserInVoiceChannelPrecondition],
] as const;

export async function registerSapphireCommands() {
  for (const [name, piece] of commands) {
    // AI commands stay defined but are not loaded into Discord while AI is off.
    if (name === 'ia' && !isAiEnabled()) continue;
    await container.stores.loadPiece({ name, piece, store: 'commands' });
  }
}

export async function registerSapphireInteractionHandlers() {
  for (const [name, piece] of interactionHandlers) {
    await container.stores.loadPiece({
      name,
      piece,
      store: 'interaction-handlers',
    });
  }
}

export async function registerSapphireListeners() {
  for (const [name, piece] of listeners) {
    await container.stores.loadPiece({ name, piece, store: 'listeners' });
  }
}

export async function registerSapphirePreconditions() {
  for (const [name, piece] of preconditions) {
    await container.stores.loadPiece({ name, piece, store: 'preconditions' });
  }
}

export async function registerSapphirePieces() {
  await registerSapphireCommands();
  await registerSapphireInteractionHandlers();
  await registerSapphireListeners();
  await registerSapphirePreconditions();
}
