import { HttpError } from '@marquinhos/api-client/bot';
import { buildWordleConversation } from '@marquinhos/commands/games/termoConversation';
import { previousRecifeDate } from '@marquinhos/commands/games/termoDate';
import {
  dailyLeaderboardRow,
  sendTermoStatusBroadcast,
} from '@marquinhos/commands/games/termoLeaderboardImage';
import { collectVerifiedLeaderboard } from '@marquinhos/commands/games/termoLeaderboardMembers';
import { GuildConfig } from '@marquinhos/config/guild';
import {
  createWordleBingo,
  createWordleGoal,
  forceNewWordleWord,
  getWordleConfig,
  getWordleDayGuesses,
  getWordleLeaderboard,
  getWordleTheme,
  listUncertainWordleNotifications,
  resolveWordleNotification,
  setWordleNotificationConfig,
  setWordleTheme,
} from '@marquinhos/services/wordle/wordleApi';
import { gameChannelsModal } from '@marquinhos/ui/gameChannels';
import {
  buildTermoLeaderboardImage,
  buildWordHiddenPreviewImage,
  type DailyEntry,
  type RankedEntry,
} from '@marquinhos/ui/screens/termo';
import {
  asTextChannel,
  baseEmbed,
  fetchAvatarBuffer,
} from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import { Command } from '@sapphire/framework';
import {
  AttachmentBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ThreadAutoArchiveDuration,
} from 'discord.js';
import { z } from 'zod';
import { announceYesterday } from './announceYesterday';

const LeaderboardPeriodSchema = z.enum([
  'daily',
  'weekly',
  'monthly',
  'all-time',
]);

export async function handleTermoAdmin(
  interaction: Command.ChatInputCommandInteraction,
): Promise<void> {
  const sub = interaction.options.getSubcommand(true);
  if (
    !interaction.guildId ||
    !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  ) {
    await interaction.reply({
      content:
        '❌ Somente administradores neste servidor podem gerenciar o Terminhos.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  if (sub === 'tema') {
    const parsed = z
      .enum(['default', 'christmas'])
      .safeParse(interaction.options.getString('tema', true));
    if (!parsed.success) {
      await interaction.reply({
        content: 'Tema inválido.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      await setWordleTheme(interaction.guildId, parsed.data);
      await interaction.editReply({
        content:
          parsed.data === 'christmas'
            ? '🎄 Tema de Natal ativado neste servidor.'
            : 'Tema padrão ativado neste servidor.',
      });
    } catch (error) {
      logger.warn('admin termo theme failed', error);
      await interaction.editReply({
        content: 'Não foi possível salvar o tema.',
      });
    }
    return;
  }
  if (sub === 'conversa') {
    if (
      !interaction.guildId ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      await interaction.reply({
        content: '❌ Somente administradores podem iniciar a conversa.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const date = interaction.options.getString('dia', true);
      const content = buildWordleConversation(date, previousRecifeDate());
      if (!content) {
        await interaction.editReply({
          content: '❌ Escolha uma data válida que já terminou em Recife.',
        });
        return;
      }
      const config = await getWordleConfig(interaction.guildId);
      const channel = config.data.channelId
        ? asTextChannel(
            interaction.client.channels.cache.get(config.data.channelId),
          )
        : null;
      if (!channel || channel.guildId !== interaction.guildId) {
        await interaction.editReply({
          content: '❌ Configure um canal do Terminhos neste servidor.',
        });
        return;
      }
      const day = await getWordleDayGuesses(interaction.guildId, date);
      if (!day.data || day.data.wordDate !== date) {
        await interaction.editReply({
          content: '❌ Não há partida registrada para essa data.',
        });
        return;
      }
      await channel.send({ content, allowedMentions: { parse: [] } });
      await interaction.editReply({
        content: `✅ Conversa publicada em <#${channel.id}>.`,
      });
    } catch (error) {
      logger.warn('admin termo conversa failed', error);
      await interaction.editReply({
        content: '❌ Não foi possível iniciar a conversa.',
      });
    }
    return;
  }
  if (sub === 'bingo') {
    if (
      !interaction.guildId ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      await interaction.reply({
        content: '❌ Somente administradores podem agendar o bingo.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const firstDate = interaction.options.getString('inicio', true);
      const lastDate = interaction.options.getString('fim', true);
      const allowMulti = interaction.options.getBoolean('multiplas', true);
      await createWordleBingo(
        interaction.guildId,
        firstDate,
        lastDate,
        allowMulti,
      );
      await interaction.editReply({
        content: `✅ Bingo agendado de ${firstDate} a ${lastDate} (horário de Recife).`,
      });
    } catch (error) {
      logger.warn('admin termo bingo failed', error);
      await interaction.editReply({
        content:
          '❌ Não foi possível agendar o bingo. Confira as datas futuras.',
      });
    }
    return;
  }
  if (sub === 'incertos' || sub === 'conciliar') {
    if (
      !interaction.guildId ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      await interaction.reply({
        content: '❌ Somente administradores podem conciliar anúncios.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      if (sub === 'incertos') {
        const rows = (
          await listUncertainWordleNotifications(interaction.guildId)
        ).data;
        const lines = rows.map(
          (row) =>
            `• \`${row.id}\` · ${row.kind} · ${row.channelId ? `<#${row.channelId}>` : 'sem canal'}`,
        );
        await interaction.editReply({
          content: lines.length
            ? `Confira cada canal antes de conciliar:\n${lines.join('\n')}`.slice(
                0,
                1900,
              )
            : 'Nenhum anúncio aguardando conferência.',
        });
      } else {
        const id = interaction.options.getString('id', true);
        const result = interaction.options.getString('resultado', true);
        const messageId = interaction.options.getString('mensagem');
        if (
          result === 'found' &&
          (!messageId || !/^\d{1,20}$/.test(messageId))
        ) {
          await interaction.editReply({
            content: '❌ Informe o ID da mensagem encontrada no Discord.',
          });
          return;
        }
        if (result !== 'found' && result !== 'confirmed_absent') {
          await interaction.editReply({
            content: '❌ Resultado inválido.',
          });
          return;
        }
        const body =
          result === 'found'
            ? ({ id, result, messageId: messageId! } as const)
            : ({ id, result } as const);
        const response = await resolveWordleNotification(
          interaction.guildId,
          body,
        );
        await interaction.editReply({
          content: response.data.recorded
            ? '✅ Conferência registrada.'
            : '❌ Anúncio não encontrado ou já conciliado.',
        });
      }
    } catch (error) {
      logger.warn('admin termo conciliacao failed', error);
      await interaction.editReply({
        content: '❌ Não foi possível consultar ou conciliar os anúncios.',
      });
    }
    return;
  }
  if (sub === 'anuncios') {
    if (
      !interaction.guildId ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      await interaction.reply({
        content: '❌ Somente administradores podem configurar anúncios.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const channel = interaction.options.getChannel('canal');
      await setWordleNotificationConfig(interaction.guildId, {
        channelId: channel?.id ?? null,
        collective: interaction.options.getBoolean('coletivo', true),
        weekly: interaction.options.getBoolean('resumo', true),
      });
      await interaction.editReply({
        content: channel
          ? `✅ Preferências salvas para <#${channel.id}>.`
          : '✅ Preferências salvas. Os anúncios ficarão pendentes até um canal ser configurado.',
      });
    } catch (error) {
      logger.warn('admin termo anuncios: configuration failed', error);
      await interaction.editReply({
        content: '❌ Não foi possível salvar as preferências.',
      });
    }
    return;
  }
  if (sub === 'meta') {
    if (
      !interaction.guildId ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      await interaction.reply({
        content: '❌ Somente administradores podem criar metas neste servidor.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const target = interaction.options.getInteger('alvo', true);
      const firstDate = interaction.options.getString('inicio', true);
      const lastDate = interaction.options.getString('fim', true);
      await createWordleGoal(interaction.guildId, target, firstDate, lastDate);
      await interaction.editReply({
        content: `✅ Meta agendada: ${target} participações de ${firstDate} a ${lastDate} (horário de Recife).`,
      });
    } catch (error) {
      logger.warn('admin termo meta: failed to create goal', error);
      await interaction.editReply({
        content:
          '❌ Não foi possível agendar a meta. Confira o alvo e as datas futuras no formato AAAA-MM-DD.',
      });
    }
    return;
  }
  if (sub === 'canal') {
    try {
      const { data } = await getWordleConfig(interaction.guildId, 'modal');
      await interaction.showModal(gameChannelsModal(data));
    } catch (error) {
      logger.warn('admin termo canal: modal failed', error);
      await interaction.reply({
        content: 'Não consegui abrir a configuração dos canais.',
        flags: MessageFlags.Ephemeral,
      });
    }
    return;
  }

  if (sub === 'novo') {
    await interaction.deferReply();

    try {
      const response = await forceNewWordleWord(interaction.guildId!);
      const result = response.data;

      const previewBuffer = await buildWordHiddenPreviewImage(
        result.wordLength,
        { appearance: await getWordleTheme(interaction.guildId) },
      );
      const previewAttachment = new AttachmentBuilder(previewBuffer, {
        name: 'nova-palavra-admin.png',
      });

      const adminEmbed = new EmbedBuilder()
        .setTitle('Nova palavra definida')
        .addFields(
          { name: 'Palavra', value: result.word, inline: true },
          {
            name: 'Data',
            value: result.wordDate.split('-').reverse().join('/'),
            inline: true,
          },
          {
            name: 'Jogadores (rodada anterior)',
            value: String(result.stats?.playersCount ?? 0),
            inline: true,
          },
          {
            name: 'Acertos',
            value: String(result.stats?.winnersCount ?? 0),
            inline: true,
          },
          {
            name: 'Média',
            value: (result.stats?.avgAttempts ?? 0).toFixed(1),
            inline: true,
          },
        )
        .setColor(0x588157)
        .setImage('attachment://nova-palavra-admin.png');

      const adminMessage = await interaction.editReply({
        embeds: [adminEmbed],
        files: [previewAttachment],
      });

      const adminThread = await adminMessage.startThread({
        name: `Nova palavra - ${result.wordLength} letras`,
        autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
      });
      await adminThread.edit({ flags: adminThread.flags.add(2097152) });

      try {
        const configResponse = await getWordleConfig(interaction.guildId!);
        const channelId = configResponse.data.channelId;
        if (!channelId) return;
        const wordleChannel = asTextChannel(
          interaction.client.channels.cache.get(channelId),
        );
        if (!wordleChannel) return;
        const embed = baseEmbed(interaction.client)
          .setTitle(`Novo Terminho - ${result.wordLength} letras`)
          .setDescription('tomara que errem.')
          .setColor(0x588157)
          .setImage('attachment://nova-palavra-admin.png');

        const announcement = await wordleChannel.send({
          content: `<@&${GuildConfig.TERMINHOS_ANNOUNCE_ROLE_ID}>`,
          embeds: [embed],
          files: [previewAttachment],
        });
        const announcementThread = await announcement.startThread({
          name: `Novo Terminho - ${result.wordLength} letras`,
          autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
        });
        await announcementThread.edit({
          flags: announcementThread.flags.add(2097152),
        });
      } catch (err) {
        logger.warn('admin termo novo: Error posting to wordle channel:', err);
      }
    } catch (err) {
      if (err instanceof HttpError && err.response?.status === 409) {
        await interaction.editReply({
          content: '❌ A palavra global só muda na virada do dia.',
        });
        return;
      }
      logger.warn('admin termo novo: Error generating word:', err);
      await interaction.editReply({
        content: '❌ Erro ao gerar nova palavra.',
      });
    }
    return;
  }

  if (sub === 'anunciar') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (!interaction.inCachedGuild()) {
      await interaction.editReply('Servidor indisponível.');
      return;
    }
    const game = z
      .enum(['termo', 'nyt', 'ambos'])
      .parse(interaction.options.getString('jogo', true));
    const resend = interaction.options.getBoolean('reenviar-wordle') === true;
    await interaction.editReply(
      await announceYesterday(interaction.guild, game, resend),
    );
    return;
  }

  if (sub === 'status') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const configResponse = await getWordleConfig(interaction.guildId!);
      const channelId = configResponse.data.channelId;
      const channel = channelId
        ? asTextChannel(interaction.client.channels.cache.get(channelId))
        : undefined;

      if (!channel) {
        await interaction.editReply({
          content: '❌ Nenhum canal do Termo configurado para este servidor.',
        });
        return;
      }

      const sent = await sendTermoStatusBroadcast(
        interaction.client,
        interaction.guildId!,
        channel,
      );

      await interaction.editReply({
        content: sent
          ? `✅ Status enviado em ${channel}.`
          : 'ℹ️ Ainda não há tentativas hoje para mostrar.',
      });
    } catch (err) {
      logger.warn('admin termo status: Error sending status:', err);
      await interaction.editReply({
        content: '❌ Erro ao enviar status.',
      });
    }
    return;
  }

  if (sub === 'leaderboard') {
    const rawPeriod = interaction.options.getString('periodo', true);
    const period = LeaderboardPeriodSchema.parse(rawPeriod);

    await interaction.deferReply();

    try {
      const guild = interaction.guild!;
      let entries: (DailyEntry | RankedEntry)[];
      let groupStreak: number;

      if (period === 'daily') {
        const response = await collectVerifiedLeaderboard(
          (offset) =>
            getWordleLeaderboard(
              interaction.guildId!,
              period,
              undefined,
              offset,
            ),
          (user) => guild.members.fetch({ user }),
        );
        groupStreak = response.groupStreak;
        entries = await Promise.all(
          response.entries.map(({ entry, member }, i) =>
            dailyLeaderboardRow(entry, member, i + 1, true),
          ),
        );
      } else {
        const response = await collectVerifiedLeaderboard(
          (offset) =>
            getWordleLeaderboard(
              interaction.guildId!,
              period,
              undefined,
              offset,
            ),
          (user) => guild.members.fetch({ user }),
        );
        groupStreak = response.groupStreak;
        entries = await Promise.all(
          response.entries.map(async ({ entry: e, member }, i) => {
            const avatar = await fetchAvatarBuffer(member);
            return {
              rank: i + 1,
              displayName: member.displayName,
              avgScore: e.avgScore,
              totalDays: e.totalDays,
              showcase: e.showcase,
              avatar,
            };
          }),
        );
      }

      const buffer = await buildTermoLeaderboardImage(
        entries,
        period,
        groupStreak,
        { appearance: await getWordleTheme(interaction.guildId) },
      );
      const attachment = new AttachmentBuilder(buffer, {
        name: 'terminhos-ranking.png',
      });

      const embed = baseEmbed(interaction.client)
        .setColor(0x588157)
        .setImage('attachment://terminhos-ranking.png');

      await interaction.editReply({
        embeds: [embed],
        files: [attachment],
      });
    } catch (err) {
      logger.error('admin termo leaderboard: Error fetching ranking:', err);
      await interaction.editReply({
        content: '❌ Erro ao buscar o ranking.',
      });
    }
    return;
  }
}
