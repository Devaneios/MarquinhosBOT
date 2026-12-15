import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { matchMaker } from 'colyseus';
import { CryptoModule } from 'common/crypto.module';
import { BotAuthGuard } from 'common/guards/bot-auth.guard';
import { SharedBucketThrottlerGuard } from 'common/guards/shared-bucket-throttler.guard';
import { DatabaseModule } from 'database/database.module';
import { DiscordModule } from 'integrations/discord/discord.module';
import { ActivityAccessService } from 'modules/activity/activity-access.service';
import { ActivityDeepLinkService } from 'modules/activity/activity-deep-link.service';
import { ActivitySessionService } from 'modules/activity/activity-session.service';
import { ActivityController } from 'modules/activity/activity.controller';
import { ACTIVITY_ROOM_QUERY } from 'modules/activity/activity.tokens';
import { BoggleWordBankService } from 'modules/activity/games/boggle/boggle-word-bank.service';
import { PongCompetitionService } from 'modules/activity/games/pong/pong-competition.service';
import { PongTournamentService } from 'modules/activity/games/pong/pong-tournament.service';
import { WsSessionTokenService } from 'modules/activity/ws-session-token';
import { GamificationModule } from 'modules/gamification/gamification.module';
import { RedisThrottlerStorage } from 'redis/redis-throttler.storage';
import { RedisModule } from 'redis/redis.module';
import { ActivityPresenceService } from './activity-presence.service';

@Module({
  imports: [
    DatabaseModule,
    CryptoModule,
    DiscordModule,
    GamificationModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        storage,
        throttlers: [{ name: 'default', ttl: 60_000, limit: 20 }],
      }),
    }),
  ],
  controllers: [ActivityController],
  providers: [
    ThrottlerGuard,
    ActivityPresenceService,
    BotAuthGuard,
    SharedBucketThrottlerGuard,
    ActivityAccessService,
    BoggleWordBankService,
    ActivityDeepLinkService,
    ActivitySessionService,
    PongCompetitionService,
    PongTournamentService,
    WsSessionTokenService,
    {
      provide: ACTIVITY_ROOM_QUERY,
      useValue: matchMaker.query.bind(matchMaker),
    },
  ],
  exports: [
    BoggleWordBankService,
    ActivityDeepLinkService,
    PongCompetitionService,
    PongTournamentService,
    WsSessionTokenService,
  ],
})
export class ActivityModule {}
