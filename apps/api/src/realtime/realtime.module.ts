import { Module } from '@nestjs/common';
import { ActivityModule } from 'modules/activity/activity.module';
import { BlackjackService } from 'modules/activity/games/blackjack/blackjack.service';
import { BoggleWordBankService } from 'modules/activity/games/boggle/boggle-word-bank.service';
import { PongCompetitionService } from 'modules/activity/games/pong/pong-competition.service';
import { WsSessionTokenService } from 'modules/activity/ws-session-token';
import { GamificationModule } from 'modules/gamification/gamification.module';
import { GamificationService } from 'modules/gamification/gamification.service';
import { WordleModule } from 'modules/wordle/wordle.module';
import { WordleService } from 'modules/wordle/wordle.service';
import { WordBankService } from 'modules/wordle/words/word-bank.service';
import { GameServer } from 'realtime/game-server.service';
import { ROOM_DEPENDENCIES } from 'realtime/room-dependencies';
import { RedisModule } from 'redis/redis.module';

@Module({
  imports: [RedisModule, ActivityModule, GamificationModule, WordleModule],
  providers: [
    GameServer,
    BlackjackService,
    {
      provide: ROOM_DEPENDENCIES,
      useFactory: (
        blackjack: BlackjackService,
        gamification: GamificationService,
        wordle: WordleService,
        wordBank: WordBankService,
        boggleWordBank: BoggleWordBankService,
        pongCompetition: PongCompetitionService,
        wsSessionTokens: WsSessionTokenService,
      ) => ({
        blackjack,
        gamification,
        wordle,
        wordBank,
        boggleWordBank,
        pongCompetition,
        wsSessionTokens,
      }),
      inject: [
        BlackjackService,
        GamificationService,
        WordleService,
        WordBankService,
        BoggleWordBankService,
        PongCompetitionService,
        WsSessionTokenService,
      ],
    },
  ],
  exports: [GameServer],
})
export class RealtimeModule {}
