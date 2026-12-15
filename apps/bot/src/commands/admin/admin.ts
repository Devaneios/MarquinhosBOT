import { GameManager } from '@marquinhos/game/core/GameManager';
import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import { healthCheck } from '@marquinhos/services/healthApi';
import { getNextWordlistReviewWord } from '@marquinhos/services/wordle/wordleApi';
import { baseEmbed } from '@marquinhos/utils/discord';
import { getRecentErrors } from '@marquinhos/utils/errorHistory';
import { logger } from '@marquinhos/utils/logger';
import { Command } from '@sapphire/framework';
import { MessageFlags, PermissionFlagsBits } from 'discord.js';
import { handleTermoAdmin } from './termoAdmin';
import {
  buildWordlistReviewActionRow,
  buildWordlistReviewContent,
} from './wordlistReviewResponse';

export class AdminCommand extends MarquinhosCommand {
  public constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions['admin']);
  }

  override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    const subgroup = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand(true);

    if (subgroup === null && sub === 'status') {
      await this.handleStatus(interaction);
      return;
    }

    if (subgroup === 'termo') {
      await handleTermoAdmin(interaction);
      return;
    }

    if (subgroup === 'wordlist') {
      if (
        !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
      ) {
        await interaction.reply({
          content: '❌ Somente administradores podem revisar a wordlist.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      if (sub === 'review') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        try {
          const response = await getNextWordlistReviewWord();
          await interaction.editReply({
            content: buildWordlistReviewContent(response.data),
            components: response.data.done
              ? []
              : [buildWordlistReviewActionRow()],
          });
        } catch (err) {
          logger.warn('admin wordlist review: Error fetching next word:', err);
          await interaction.editReply({
            content: '❌ Erro ao buscar a próxima palavra.',
          });
        }
        return;
      }
    }
  }

  private async handleStatus(interaction: Command.ChatInputCommandInteraction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const start = performance.now();
    const apiOnline = await healthCheck();
    const latencyMs = Math.round(performance.now() - start);

    const debugInfo = GameManager.getInstance().debugInfo();
    const sessionsByType = debugInfo.sessions.reduce<Record<string, number>>(
      (acc, s) => {
        acc[s.type] = (acc[s.type] ?? 0) + 1;
        return acc;
      },
      {},
    );
    const sessionsSummary =
      Object.keys(sessionsByType).length > 0
        ? Object.entries(sessionsByType)
            .map(([type, count]) => `${type}: ${count}`)
            .join(', ')
        : 'Nenhuma sessão ativa';

    const recentErrors = getRecentErrors();
    const errorsSummary =
      recentErrors.length > 0
        ? recentErrors
            .slice(-5)
            .map(
              (e) =>
                `[${e.logLevel}] ${e.origin} (${e.timestamp.toLocaleTimeString('pt-BR')})`,
            )
            .join('\n')
        : 'Nenhum erro nos últimos 15 minutos';

    const uptimeSeconds = Math.round(process.uptime());
    const memoryMb = Math.round(process.memoryUsage().rss / 1024 / 1024);

    const embed = baseEmbed(this.container.client)
      .setTitle('Status do Marquinhos')
      .addFields(
        {
          name: 'API',
          value: apiOnline ? `✅ Online (${latencyMs}ms)` : '❌ Offline',
          inline: true,
        },
        {
          name: 'Ping Discord',
          value: `${interaction.client.ws.ping}ms`,
          inline: true,
        },
        {
          name: 'Uptime',
          value: `${Math.floor(uptimeSeconds / 3600)}h ${Math.floor((uptimeSeconds % 3600) / 60)}m`,
          inline: true,
        },
        { name: 'Memória', value: `${memoryMb}MB`, inline: true },
        {
          name: `Sessões ativas (${debugInfo.activeSessions})`,
          value: sessionsSummary,
        },
        {
          name: `Erros recentes (${recentErrors.length})`,
          value: errorsSummary,
        },
      )
      .setColor(0x588157);

    await interaction.editReply({ embeds: [embed] });
  }
}
