import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import { healthCheck } from '@marquinhos/services/healthApi';
import { baseEmbed } from '@marquinhos/utils/discord';
import { Command } from '@sapphire/framework';

export class ApiStatusCommand extends MarquinhosCommand {
  public constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions['apistatus']);
  }

  override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    await interaction.deferReply();
    const online = await healthCheck();
    const embed = baseEmbed(this.container.client);
    embed
      .setAuthor({
        name: interaction.user.username,
        iconURL: interaction.user.avatarURL() ?? undefined,
      })
      .setDescription(
        online
          ? '✅ API online and responding normally.'
          : '❌ API is unreachable.',
      );
    await interaction.editReply({ embeds: [embed] });
  }
}
