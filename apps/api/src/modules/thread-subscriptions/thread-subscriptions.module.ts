import { Module } from '@nestjs/common';
import { BotAuthGuard } from 'common/guards/bot-auth.guard';
import { ConfigModule } from 'config/config.module';
import { DatabaseModule } from 'database/database.module';
import { ThreadSubscriptionsController } from './thread-subscriptions.controller';

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [ThreadSubscriptionsController],
  providers: [BotAuthGuard],
})
export class ThreadSubscriptionsModule {}
