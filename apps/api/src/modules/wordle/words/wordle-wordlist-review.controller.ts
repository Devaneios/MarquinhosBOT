import type { ContractResponseInput } from '@marquinhos/contracts/http/contract';
import * as contract from '@marquinhos/contracts/http/routes/wordle/admin';
import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { BotAuth } from 'common/decorators/auth.decorators';
import {
  ContractInput,
  type ContractInputValue,
} from 'common/decorators/contract-input.decorator';
import { OnRouteError } from 'common/decorators/on-route-error.decorator';
import { WordleWordlistReviewService } from 'modules/wordle/words/wordle-wordlist-review.service';

@Controller('wordle')
@BotAuth()
export class WordleWordlistReviewController {
  constructor(private readonly wordlistReview: WordleWordlistReviewService) {}

  @Get('wordlist-pool-stats')
  @OnRouteError({
    event: 'wordle.controller.get_wordlist_pool_stats_failed',
    message: 'Erro interno.',
  })
  async getWordlistPoolStats(): Promise<
    ContractResponseInput<typeof contract.getWordlistPoolStats>
  > {
    return { data: await this.wordlistReview.getWordlistPoolStats() };
  }

  @Get('review/next')
  @OnRouteError({
    event: 'wordle.controller.get_next_review_word_failed',
    message: 'Erro interno.',
  })
  async getNextReviewWord(): Promise<
    ContractResponseInput<typeof contract.getNextReviewWord>
  > {
    return { data: await this.wordlistReview.getNextReviewWord() };
  }

  @Post('review/decision')
  @HttpCode(200)
  @OnRouteError({
    event: 'wordle.controller.submit_review_decision_failed',
    message: 'Erro interno.',
  })
  async submitReviewDecision(
    @ContractInput(
      contract.submitReviewDecision,
      'word e decision ("keep" ou "remove") são obrigatórios.',
    )
    input: ContractInputValue<typeof contract.submitReviewDecision>,
  ): Promise<ContractResponseInput<typeof contract.submitReviewDecision>> {
    return {
      data: await this.wordlistReview.submitReviewDecision(
        input.body.word,
        input.body.decision,
      ),
    };
  }
}
