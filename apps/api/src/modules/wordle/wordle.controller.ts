import type { ContractResponseInput } from '@marquinhos/contracts/http/contract';
import * as contractAdmin from '@marquinhos/contracts/http/routes/wordle/admin';
import * as contractCommunity from '@marquinhos/contracts/http/routes/wordle/community';
import * as contractDeliveries from '@marquinhos/contracts/http/routes/wordle/deliveries';
import * as contractGameplay from '@marquinhos/contracts/http/routes/wordle/gameplay';
import * as contractNotifications from '@marquinhos/contracts/http/routes/wordle/notifications';
import * as contractProgression from '@marquinhos/contracts/http/routes/wordle/progression';
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Post,
} from '@nestjs/common';
import { BotAuth } from 'common/decorators/auth.decorators';
import {
  ContractInput,
  type ContractInputValue,
} from 'common/decorators/contract-input.decorator';
import { OnRouteError } from 'common/decorators/on-route-error.decorator';
import { WordlePlayerOverviewService } from 'modules/wordle/progression/wordle-player-overview.service';
import { WordleShowcaseService } from 'modules/wordle/progression/wordle-showcase.service';

import {
  GlobalWordleCannotForce,
  WordleService,
} from 'modules/wordle/wordle.service';

const contract = {
  ...contractProgression,
  ...contractCommunity,
  ...contractNotifications,
  ...contractGameplay,
  ...contractAdmin,
  ...contractDeliveries,
};

@Controller('wordle')
@BotAuth()
export class WordleController {
  constructor(
    private readonly service: WordleService,
    private readonly showcase: WordleShowcaseService,
    private readonly overview: WordlePlayerOverviewService,
  ) {}

  @Post('presence')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.record_presence_failed',
    message: 'Erro interno.',
  })
  async recordPresence(
    @ContractInput(
      contract.recordPresence,
      'userId e guildId são obrigatórios.',
    )
    input: ContractInputValue<typeof contract.recordPresence>,
  ): Promise<ContractResponseInput<typeof contract.recordPresence>> {
    await this.service.recordParticipation(
      input.body.userId,
      input.body.guildId,
    );
    return { data: { recorded: true } };
  }

  @Get('achievements/:guildId/:userId')
  @OnRouteError({
    event: 'wordle.controller.get_achievements_failed',
    message: 'Erro interno.',
  })
  async getAchievements(
    @ContractInput(
      contract.getAchievements,
      'guildId e userId são obrigatórios.',
    )
    input: ContractInputValue<typeof contract.getAchievements>,
  ): Promise<ContractResponseInput<typeof contract.getAchievements>> {
    const { userId, guildId } = input.params;
    return {
      data: await this.overview.getPublicPlayerOverview(userId, guildId),
    };
  }

  @Post('guess')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.submit_guess_failed',
    message: 'Erro interno.',
  })
  async submitGuess(
    @ContractInput(
      contract.submitGuess,
      'userId, guildId e guess são obrigatórios.',
    )
    input: ContractInputValue<typeof contract.submitGuess>,
  ): Promise<ContractResponseInput<typeof contract.submitGuess>> {
    const { userId, guildId, guess, requestId, date } = input.body;
    const result = await this.service.submitGuess(
      userId,
      guildId,
      guess,
      false,
      requestId,
      date,
    );
    if ('error' in result)
      throw new BadRequestException({ message: result.error });
    return { data: result };
  }

  @Post('draft')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.write_draft_failed',
    message: 'Erro interno.',
  })
  async writeDraft(
    @ContractInput(contract.writeDraft, 'Rascunho inválido.')
    input: ContractInputValue<typeof contract.writeDraft>,
  ): Promise<ContractResponseInput<typeof contract.writeDraft>> {
    const { userId, guildId, ...draft } = input.body;
    return { data: await this.service.writeDraft(userId, guildId, draft) };
  }

  @Get('stats/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_stats_failed',
    message: 'Erro interno.',
  })
  async getStats(
    @ContractInput(contract.getStats, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.getStats>,
  ): Promise<ContractResponseInput<typeof contract.getStats>> {
    return { data: await this.service.getDailyStats(input.params.guildId) };
  }

  @Get('session/:userId/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_user_session_failed',
    message: 'Erro interno.',
  })
  async getUserSession(
    @ContractInput(
      contract.getUserSession,
      'userId e guildId são obrigatórios.',
    )
    input: ContractInputValue<typeof contract.getUserSession>,
  ): Promise<ContractResponseInput<typeof contract.getUserSession>> {
    const { userId, guildId } = input.params;
    return { data: await this.service.getUserSession(userId, guildId) };
  }

  @Get('day-guesses/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_day_guesses_failed',
    message: 'Erro interno.',
  })
  async getDayGuesses(
    @ContractInput(contract.getDayGuesses, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.getDayGuesses>,
  ): Promise<ContractResponseInput<typeof contract.getDayGuesses>> {
    return {
      data: await this.service.getDayGuesses(
        input.params.guildId,
        input.query.date,
      ),
    };
  }

  @Post('admin/force-new-word')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.force_new_word_failed',
    message: 'Erro interno.',
  })
  async forceNewWord(
    @ContractInput(contract.forceNewWord, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.forceNewWord>,
  ): Promise<ContractResponseInput<typeof contract.forceNewWord>> {
    const { guildId } = input.body;
    try {
      const result = await this.service.forceNewWord(guildId);
      const stats = await this.service.getDailyStats(guildId);
      return { data: { ...result, stats } };
    } catch (error) {
      if (error instanceof GlobalWordleCannotForce) {
        throw new ConflictException({ message: error.message });
      }
      throw error;
    }
  }

  @Post('rotate')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.rotate_daily_word_failed',
    message: 'Erro interno.',
  })
  async rotateDailyWord(
    @ContractInput(contract.rotateDailyWord, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.rotateDailyWord>,
  ): Promise<ContractResponseInput<typeof contract.rotateDailyWord>> {
    return { data: await this.service.rotateDailyWord(input.body.guildId) };
  }

  @Get('leaderboard/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_leaderboard_failed',
    message: 'Erro interno.',
  })
  async getLeaderboard(
    @ContractInput(contract.getLeaderboard, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.getLeaderboard>,
  ): Promise<ContractResponseInput<typeof contract.getLeaderboard>> {
    const { guildId } = input.params;
    const { period, date, offset } = input.query;
    const data = await this.service.getLeaderboard(
      guildId,
      10,
      period,
      date,
      offset,
    );
    const groupStreak = await this.service.getGroupStreak(guildId);
    const icons = await this.showcase.getIcons(
      data.map((entry) => entry.userId),
    );
    const entries = data.map((entry) => ({
      ...entry,
      ...(icons.has(entry.userId) ? { showcase: icons.get(entry.userId) } : {}),
    })) as typeof data;
    return { data: entries, groupStreak };
  }

  @Post('nyt/claim')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.nyt_claim_failed',
    message: 'Erro interno.',
  })
  async claimNytWordle(
    @ContractInput(contract.claimNytWordle, 'Destino ou data inválidos.')
    input: ContractInputValue<typeof contract.claimNytWordle>,
  ): Promise<ContractResponseInput<typeof contract.claimNytWordle>> {
    const { guildId, channelId, date } = input.body;
    return {
      data: await this.service.claimNytWordle(
        guildId,
        channelId,
        date,
        input.body.resend,
      ),
    };
  }

  @Post('nyt/release')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.nyt_release_failed',
    message: 'Erro interno.',
  })
  async releaseNytWordle(
    @ContractInput(contract.releaseNytWordle, 'Reserva inválida.')
    input: ContractInputValue<typeof contract.releaseNytWordle>,
  ): Promise<ContractResponseInput<typeof contract.releaseNytWordle>> {
    const { guildId, claimId } = input.body;
    return {
      data: { released: await this.service.releaseNytWordle(guildId, claimId) },
    };
  }

  @Post('config')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.set_config_failed',
    message: 'Erro interno.',
  })
  async setConfig(
    @ContractInput(contract.setConfig, 'guildId e channelId são obrigatórios.')
    input: ContractInputValue<typeof contract.setConfig>,
  ): Promise<ContractResponseInput<typeof contract.setConfig>> {
    const { guildId, channelId } = input.body;
    if (
      !(await this.service.setConfig(
        guildId,
        channelId,
        input.body.nytChannelId,
        input.body.expected,
      ))
    )
      throw new ConflictException({ message: 'Configuração alterada.' });
    return { message: 'Configuração salva.' };
  }

  @Get('validate/:guildId')
  @OnRouteError({
    event: 'wordle.controller.validate_guess_failed',
    message: 'Erro interno.',
  })
  async validateGuess(
    @ContractInput(contract.validateGuess, 'guildId e guess são obrigatórios.')
    input: ContractInputValue<typeof contract.validateGuess>,
  ): Promise<ContractResponseInput<typeof contract.validateGuess>> {
    return {
      data: await this.service.validateGuess(
        input.params.guildId,
        input.query.guess,
      ),
    };
  }

  @Get('config/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_config_failed',
    message: 'Erro interno.',
  })
  async getConfig(
    @ContractInput(contract.getConfig, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.getConfig>,
  ): Promise<ContractResponseInput<typeof contract.getConfig>> {
    return { data: await this.service.getConfig(input.params.guildId) };
  }

  @Post('mark-announced')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.mark_announced_failed',
    message: 'Erro interno.',
  })
  async markAnnounced(
    @ContractInput(contract.markAnnounced, 'userId e guildId são obrigatórios.')
    input: ContractInputValue<typeof contract.markAnnounced>,
  ): Promise<ContractResponseInput<typeof contract.markAnnounced>> {
    const claimed = await this.service.markAnnounced(
      input.body.userId,
      input.body.guildId,
    );
    return { data: { claimed } };
  }

  @Get('unannounced/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_unannounced_wins_failed',
    message: 'Erro interno.',
  })
  async getUnannouncedWins(
    @ContractInput(contract.getUnannouncedWins, 'guildId é obrigatório.')
    input: ContractInputValue<typeof contract.getUnannouncedWins>,
  ): Promise<ContractResponseInput<typeof contract.getUnannouncedWins>> {
    return {
      data: await this.service.getUnannouncedWins(input.params.guildId),
    };
  }

  @Get('announcement-deliveries/:guildId')
  @OnRouteError({
    event: 'wordle.controller.list_deliveries_failed',
    message: 'Erro interno.',
  })
  async listAnnouncementDeliveries(
    @ContractInput(
      contract.listAnnouncementDeliveries,
      'guildId é obrigatório.',
    )
    input: ContractInputValue<typeof contract.listAnnouncementDeliveries>,
  ): Promise<
    ContractResponseInput<typeof contract.listAnnouncementDeliveries>
  > {
    return {
      data: await this.service.listAnnouncementDeliveries(input.params.guildId),
    };
  }

  @Post('announcement-deliveries/claim')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.claim_delivery_failed',
    message: 'Erro interno.',
  })
  async claimAnnouncementDelivery(
    @ContractInput(
      contract.claimAnnouncementDelivery,
      'Identidade e destino obrigatórios.',
    )
    input: ContractInputValue<typeof contract.claimAnnouncementDelivery>,
  ): Promise<ContractResponseInput<typeof contract.claimAnnouncementDelivery>> {
    return {
      data: {
        delivery: await this.service.claimAnnouncementDelivery(input.body),
      },
    };
  }

  @Post('announcement-deliveries/complete')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.complete_delivery_failed',
    message: 'Erro interno.',
  })
  async completeAnnouncementDelivery(
    @ContractInput(
      contract.completeAnnouncementDelivery,
      'Identidade e recibo obrigatórios.',
    )
    input: ContractInputValue<typeof contract.completeAnnouncementDelivery>,
  ): Promise<
    ContractResponseInput<typeof contract.completeAnnouncementDelivery>
  > {
    return {
      data: {
        completed: await this.service.completeAnnouncementDelivery(input.body),
      },
    };
  }

  @Post('announcement-deliveries/release')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.release_delivery_failed',
    message: 'Erro interno.',
  })
  async releaseAnnouncementDelivery(
    @ContractInput(
      contract.releaseAnnouncementDelivery,
      'Identidade e motivo obrigatórios.',
    )
    input: ContractInputValue<typeof contract.releaseAnnouncementDelivery>,
  ): Promise<
    ContractResponseInput<typeof contract.releaseAnnouncementDelivery>
  > {
    return {
      data: {
        released: await this.service.releaseAnnouncementDelivery(input.body),
      },
    };
  }

  @Get('streak/:userId/:guildId')
  @OnRouteError({
    event: 'wordle.controller.get_streak_failed',
    message: 'Erro interno.',
  })
  async getStreak(
    @ContractInput(contract.getStreak, 'userId e guildId são obrigatórios.')
    input: ContractInputValue<typeof contract.getStreak>,
  ): Promise<ContractResponseInput<typeof contract.getStreak>> {
    const { userId, guildId } = input.params;
    return { data: await this.service.getStreak(userId, guildId) };
  }
}
