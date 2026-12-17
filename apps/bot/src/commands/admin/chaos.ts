import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import { coerceNumberProperty } from '@marquinhos/utils/coercion';
import { requireGuildMember } from '@marquinhos/utils/discord';
import { logger } from '@marquinhos/utils/logger';
import { Command } from '@sapphire/framework';
import {
  ChannelType,
  Collection,
  CommandInteraction,
  GuildMember,
  VoiceBasedChannel,
  VoiceChannel,
} from 'discord.js';

export const activeChaosTimers = new Set<NodeJS.Timeout>();

export class ChaosCommand extends MarquinhosCommand {
  public constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions['chaos']);
  }

  override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    const levelOfChaos = coerceNumberProperty(
      interaction.options.get('nivel_do_chaos')?.value,
      10,
    );
    if (!Number.isFinite(levelOfChaos) || levelOfChaos < 1) {
      await interaction.reply('O nível do caos deve ser pelo menos 1!');
      return;
    }
    if (levelOfChaos > 25) {
      await interaction.reply(
        'Não posso fazer isso, vocês não aguentariam tamanho caos!',
      );
      return;
    }
    const currentVoiceChannel = requireGuildMember(
      interaction.member,
      interaction,
    ).voice.channel;
    if (!currentVoiceChannel) {
      await interaction.reply('Você precisa estar em um canal de voz!');
      return;
    }

    const initialTimer = setTimeout(() => {
      activeChaosTimers.delete(initialTimer);
      void chaos2(interaction, levelOfChaos);
    }, 500);
    activeChaosTimers.add(initialTimer);

    await interaction.reply('É TILAMBUCOOOOOOO');
    await interaction.deleteReply();
  }
}

async function chaos2(interaction: CommandInteraction, limit: number) {
  try {
    const voiceChannel = requireGuildMember(interaction.member, interaction)
      .voice.channel;
    const voiceChannels = interaction.guild?.channels.cache.filter(
      (channel): channel is VoiceChannel =>
        channel.type === ChannelType.GuildVoice,
    );
    const activeUsers = voiceChannel?.members.filter((user) => !user.user.bot);
    if (!!voiceChannel && !!voiceChannels && !!activeUsers) {
      chaos3(1, voiceChannel, voiceChannels, activeUsers, limit);
    } else {
      const textChannel = await interaction.channel?.fetch().catch(() => null);
      if (textChannel?.type === ChannelType.GuildText) {
        await textChannel
          .send('Desculpe, mas houve um erro na execução.')
          .catch(() => {});
      }
      return;
    }
  } catch (error) {
    logger.error('Chaos command execution failed:', error);
  }
}

async function chaos3(
  counter: number,
  voiceChannel: VoiceBasedChannel,
  voiceChannels: Collection<string, VoiceChannel>,
  activeUsers: Collection<string, GuildMember>,
  limit: number,
) {
  if (counter <= limit) {
    const timerId = setTimeout(() => {
      activeChaosTimers.delete(timerId);
      counter++;
      const userRandomKey = activeUsers.randomKey();
      const randomVoiceChannel = voiceChannels.random();

      if (userRandomKey !== undefined && randomVoiceChannel !== undefined) {
        const usuario = activeUsers.get(userRandomKey);
        if (usuario !== undefined) {
          void usuario.voice.setChannel(randomVoiceChannel).catch(() => {});
        }
      }
      void chaos3(counter, voiceChannel, voiceChannels, activeUsers, limit);
    }, 1000);
    activeChaosTimers.add(timerId);
  } else {
    activeUsers.forEach((user) => {
      void user.voice.setChannel(voiceChannel).catch(() => {});
    });
  }
}
