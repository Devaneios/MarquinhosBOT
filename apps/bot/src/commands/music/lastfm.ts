import { env } from '@marquinhos/config/environment';
import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import { baseEmbed } from '@marquinhos/utils/discord';
import { Command } from '@sapphire/framework';

export class LastfmCommand extends MarquinhosCommand {
  public constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions['lastfm']);
  }

  override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    const lastfmEmbed = baseEmbed(this.container.client);
    const webLink = env.MARQUINHOS_WEB_URL
      ? `[Marquinhos Web](${env.MARQUINHOS_WEB_URL})`
      : 'Marquinhos Web';
    await interaction.reply({
      embeds: [
        lastfmEmbed
          .setThumbnail(
            'https://play-lh.googleusercontent.com/VFmAfWqcuV3aReZG8MMQdHRSdKWx85IW22f4RQ5xhR5U-o1_u03P7TVwsnTYa26Q1No',
          )
          .setDescription(
            `
        O marquinhos agora é integrado com o last.fm, para que seja possível registrar as músicas que você escuta nos bots de música.\n\n
        Entre em ${webLink} para configurar a sua conta!
        `,
          )
          .setTitle('Integração com o last.fm'),
      ],
    });
  }
}
