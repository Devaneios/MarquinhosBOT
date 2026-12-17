import type { ContractResponseInput } from '@marquinhos/contracts/http/contract';
import * as contract from '@marquinhos/contracts/http/routes/wordle/theme';
import {
  Controller,
  ForbiddenException,
  Get,
  Put,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ActivityGuildMember,
  BotAuth,
} from 'common/decorators/auth.decorators';
import {
  ContractInput,
  type ContractInputValue,
} from 'common/decorators/contract-input.decorator';
import { logger } from 'common/logging/logger';
import type { Request } from 'express';
import {
  DiscordGuildPermissionsError,
  DiscordService,
  type DiscordUser,
} from 'integrations/discord/discord.service';
import { WordleThemeService } from './wordle-theme.service';

@Controller('wordle')
export class WordleThemeController {
  constructor(
    private readonly themes: WordleThemeService,
    private readonly discord: DiscordService,
  ) {}

  private async requireAdmin(
    req: Request & { user: DiscordUser },
    guildId: string,
  ) {
    const token = req.headers.authorization?.split(' ')[1] ?? '';
    let admin: boolean;
    try {
      admin = await this.discord.isGuildAdministrator(
        token,
        guildId,
        req.user.id,
      );
    } catch (error) {
      logger.warn('wordle.theme_permission_verification_failed', {
        guildId,
        errorType: error instanceof Error ? error.name : 'Unknown',
        ...(error instanceof DiscordGuildPermissionsError && {
          memberStatus: error.memberStatus,
          guildStatus: error.guildStatus,
        }),
      });
      throw new ServiceUnavailableException('Discord permissions unavailable');
    }
    if (!admin)
      throw new ForbiddenException('Administrator permission required');
  }

  @Get('theme/:guildId')
  @ActivityGuildMember()
  async get(
    @ContractInput(contract.getTheme)
    input: ContractInputValue<typeof contract.getTheme>,
  ): Promise<ContractResponseInput<typeof contract.getTheme>> {
    return { data: { theme: await this.themes.get(input.params.guildId) } };
  }

  @Get('theme/:guildId/manage')
  @ActivityGuildMember()
  async manage(
    @Req() req: Request & { user: DiscordUser },
    @ContractInput(contract.manageTheme)
    input: ContractInputValue<typeof contract.manageTheme>,
  ): Promise<ContractResponseInput<typeof contract.manageTheme>> {
    await this.requireAdmin(req, input.params.guildId);
    return { data: { theme: await this.themes.get(input.params.guildId) } };
  }

  @Put('theme/:guildId')
  @ActivityGuildMember()
  async update(
    @Req() req: Request & { user: DiscordUser },
    @ContractInput(contract.updateTheme)
    input: ContractInputValue<typeof contract.updateTheme>,
  ): Promise<ContractResponseInput<typeof contract.updateTheme>> {
    await this.requireAdmin(req, input.params.guildId);
    return {
      data: {
        theme: await this.themes.set(input.params.guildId, input.body.theme),
      },
    };
  }

  @Get('admin/theme/:guildId')
  @BotAuth()
  async getBot(
    @ContractInput(contract.getBotTheme)
    input: ContractInputValue<typeof contract.getBotTheme>,
  ): Promise<ContractResponseInput<typeof contract.getBotTheme>> {
    return { data: { theme: await this.themes.get(input.params.guildId) } };
  }

  @Put('admin/theme/:guildId')
  @BotAuth()
  async updateBot(
    @ContractInput(contract.updateBotTheme)
    input: ContractInputValue<typeof contract.updateBotTheme>,
  ): Promise<ContractResponseInput<typeof contract.updateBotTheme>> {
    return {
      data: {
        theme: await this.themes.set(input.params.guildId, input.body.theme),
      },
    };
  }
}
