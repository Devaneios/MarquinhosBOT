import { isDevelopmentChannelAllowed } from '@marquinhos/config/developmentScope';
import {
  InteractionHandler,
  InteractionHandlerTypes,
} from '@sapphire/framework';
import { EmbedBuilder, type StringSelectMenuInteraction } from 'discord.js';

export class GameCategorySelectHandler extends InteractionHandler {
  public constructor(ctx: InteractionHandler.LoaderContext) {
    super(ctx, {
      interactionHandlerType: InteractionHandlerTypes.SelectMenu,
    });
  }

  public override parse(interaction: StringSelectMenuInteraction) {
    if (
      interaction.customId === 'game_category_select' &&
      isDevelopmentChannelAllowed(interaction)
    ) {
      return this.some();
    }
    return this.none();
  }

  public override async run(interaction: StringSelectMenuInteraction) {
    const category = interaction.values[0];
    const embed =
      category === 'casino'
        ? new EmbedBuilder()
            .setTitle('🎰 Cassino e Sorte')
            .setColor(0xf39c12)
            .setDescription(
              'Jogos de sorte e apostas! Use `/games play <jogo>` para iniciar:',
            )
            .addFields(
              {
                name: '🃏 Blackjack (`blackjack`)',
                value: 'Chegue o mais perto possível de 21 sem estourar.',
              },
              {
                name: '🎲 Dados Mágicos (`dice`)',
                value: 'Aposte na soma, número exato, par/ímpar ou alto/baixo.',
              },
              {
                name: '🔫 Roleta Russa (`roulette`)',
                value: 'Teste sua sorte girando o tambor com amigos.',
              },
            )
        : new EmbedBuilder()
            .setTitle('🧩 Estratégia')
            .setColor(0x00ae86)
            .setDescription(
              'Jogos de lógica e estratégia! Use `/games play <jogo>` para iniciar:',
            )
            .addFields(
              {
                name: '⭕ Jogo da Velha (`tic-tac-toe`)',
                value: 'Duelo clássico 3x3 contra outro jogador.',
              },
              {
                name: '✂️ Pedra, Papel, Tesoura (`rps`)',
                value: 'Melhor de 3 contra o bot ou outro jogador.',
              },
              {
                name: '🏃 Labirinto (`maze`)',
                value: 'Navegue pelo labirinto até encontrar a saída.',
              },
            );

    await interaction.update({ embeds: [embed] });
  }
}
