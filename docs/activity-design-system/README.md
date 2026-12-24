# Design system da Activity

**[Revisão de cobertura do DS](cobertura.md)** · [Controles por arquivo](controles.md). A proposta inicial abaixo antecede a biblioteca atual. Para decidir o que falta, use a revisão de cobertura.

Mapa para planejar `@marquinhos/ui` e a biblioteca no Penpot. Os nomes da primeira coluna são propostas. O [índice](index.md) localiza as implementações atuais e os controles nativos por arquivo. A [prancha SVG](activity.svg) é uma referência estática para importar, sem vínculos de biblioteca.

## 01 · Fundamentos

A fonte é [global.css](../../apps/activity/src/styles/global.css). O conjunto `activity` em [colors.json](colors.json) traduz os 12 valores OKLCH para hex sRGB arredondado, com corte de canais fora da gama. Exemplo de correspondência entre `marquinhos.accent` e `--color-marquinhos-accent`. Preservar nomes distintos para `border-hover` e `text-disabled` mesmo com o mesmo valor. Atualizar o conjunto quando o CSS mudar.

- Superfícies usam bg, panel, border e border-hover. Conteúdo usa text, text-dim e text-disabled. Ações usam accent e accent-hover. Manter green, blue e danger separados até validar os significados por jogo.
- Usar Press Start 2P nos títulos pixelados (14 px em GameCard, 20 a 28 px em FeaturedGame). Manter o arquivo de fonte servido pela Activity por causa da CSP do Discord. Controles usam sans e dados podem usar mono.
- Criar amostras dos recortes quadrados notch-3, 4, 6 e 8 em pixels. O contorno de foco precisa permanecer visível apesar do clip-path. Verificar no navegador.
- Documentar pixelGlow e a alternativa com movimento reduzido. Animações de placar do Pong e revelação do Termo ficam nos jogos.

## 02 · Primeira extração

Medidas em pixels para raiz de 16 px. No Penpot, criar um componente principal por linha e usar propriedades independentes para as variantes.

| Penpot | Origem no código | Variantes e geometria |
| --- | --- | --- |
| Actions/ActionRow | [MenuAction](../../apps/activity/src/games/shared/shell/menu/MenuAction.tsx) e [PlayGameLink](../../apps/activity/src/features/hub/PlayGameLink.tsx) | Primary ou Secondary, com ou sem descrição. Largura fluida, mínimo 48 de altura, padding 20 × 12, gap 16, rounded-sm. Rótulo 14 semibold, descrição 12 com entrelinha 20. |
| Icons/ArrowRight | ActionArrow e SVG de PlayGameLink | 20 × 20, traço 2, cor herdada, decorativo. |
| Actions/Button | [menuButtonPrimary e menuButtonSecondary](../../apps/activity/src/games/shared/shell/menu/menuButtons.ts) | Primary ou Secondary, notch-6, padding 20 × 12, texto 14 semibold. Secondary tem fundo panel. |
| Navigation/BackChip | backChipClass no mesmo arquivo | notch-6, padding 16 × 8, texto 12 em caixa alta, tracking 0,2 em. |
| Surfaces/Panel | [MenuPanel](../../apps/activity/src/games/shared/shell/menu/MenuPanel.tsx), [GameCard](../../apps/activity/src/features/hub/GameCard.tsx) e [FeaturedGame](../../apps/activity/src/features/hub/FeaturedGame.tsx) | Fundo panel com borda de 1 e notch-8 em camada isolada. Cada composição controla espaçamento e semântica. |

Para ações, desenhar Default, Hover, FocusVisible e Disabled. Foco accent de 2 com afastamento de 4 na linha e 2 nos compactos. Desabilitado a 50% nos botões. O link do Hub não tem estado desabilitado. A linha compartilha aparência e seta. MenuAction mantém button e onSelect. PlayGameLink mantém Link, tradução e transição de rota.

## 03 · Candidatos para validar

| Família | Exemplos reais | Decisão |
| --- | --- | --- |
| Inputs/Switch | [Toggle](../../apps/activity/src/games/shared/shell/menu/Toggle.tsx) em SettingsScreen do Pong | Dois usos na mesma tela. Modelar On e Off, foco e desabilitado a 40%. Trilho 90 × 36, notch-4, cursor 26, duração 150 ms. Conferir nome acessível e aria-checked. |
| Inputs/Field e Select | CompetitiveScreen, WordleChallengesPanel, WordChainRoomBoard | Comparar rótulo, ajuda, erro, foco e valor longo antes de unificar. Separar a entrada de teclado de CurrentRow. |
| Overlays/Dialog | [PlayingNow](../../apps/activity/src/features/hub/PlayingNow.tsx) | Uma tag dialog. Registrar abertura, Escape, retorno de foco e rolagem. Comparar com detalhes de conquista antes de extrair. |
| Data/Badge e Stat | PlayerBadge, HUDStat, CoinBalance | Comparar avatar ausente, nome longo e números grandes. Manter moeda e regras de assentos locais. |

## 04 · Composições para o Penpot

Criar exemplos com instâncias dos controles. Manter os componentes React nas áreas que controlam seus dados.

| Área | Componentes | Cenários para representar |
| --- | --- | --- |
| [Shell](../../apps/activity/src/games/shared/shell) | GameHeader, GameFooter, GameEmblem, MenuScreen, GameMenu, HowToPlayScreen | Cabeçalho bar ou minimal, voltar opcional, ação à direita, menu com rolagem e instruções. |
| Feedback | ConnectingScreen, ErrorScreen, EndScreen | Conexão com e sem arte, erro com nova tentativa, fim com revanche ou saída. |
| [Hub](../../apps/activity/src/features/hub) | HubScreen, FeaturedGame, GameCard, GamePreview, PlayingNow | Destaque, catálogo, lista de jogadores e diálogo. |
| [Salas](../../apps/activity/src/features/rooms) | RoomHeader, RoomLobbyScreen, RoomView | Host, participante, espectador e espera. RoomProgress e GamePresence tratam estado e presença. |
| [Conquistas](../../apps/activity/src/shared/achievements) | AchievementBannerCard, AchievementBanners | Cartão isolado e fila. Temporizadores e efeitos permanecem na Activity. |
| Jogos | Keyboard, Tile, GuessRow, CardFace, SeatShell, Reels, tabuleiros e Canvas | Manter kits por jogo. Registrar estados de partida como exemplos visuais sem importar motores para o pacote. |

## Sequência de adoção

1. Criar páginas Fundamentos, Componentes, Composições e Jogos no arquivo da Activity. Usar o SVG como guia de posicionamento. Recriar texto, recortes e variantes como elementos nativos. A prancha simplifica fontes e o switch.
2. Extrair tema e Panel. Conferir Hub e menu lado a lado. Extrair seta e estilos de ActionRow, depois os botões compactos. Garantir que o Tailwind da Activity examine os arquivos do pacote.
3. Validar em largura estreita e larga, com texto longo, tabulação, Enter, Espaço em botões, estados desabilitados e movimento reduzido. Comparar Hub, lobby e menu de jogo antes e depois.
4. Publicar a biblioteca somente após conferir correspondência dos nomes e estados. O pacote deve funcionar sem router, Discord, traduções, conexão ou identificadores de jogos.
