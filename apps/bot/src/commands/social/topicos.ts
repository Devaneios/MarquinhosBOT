import { commandDefinitions } from '@marquinhos/lib/commandDefinitions';
import { MarquinhosCommand } from '@marquinhos/lib/MarquinhosCommand';
import { showTopics } from '@marquinhos/ui/topics';
import { Command } from '@sapphire/framework';
import { MessageFlags } from 'discord.js';

export class TopicosCommand extends MarquinhosCommand {
  constructor(context: Command.LoaderContext) {
    super(context, commandDefinitions.topicos);
  }
  override async chatInputRun(i: Command.ChatInputCommandInteraction) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (!i.inCachedGuild()) return i.editReply('Abra o painel em um servidor.');
    return showTopics(i);
  }
}
