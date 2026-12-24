# Cobertura da Activity no Penpot

O arquivo DS já tem 18 famílias e 149 variantes. A revisão de `125161fb` encontrou **quatro padrões que justificam uma família própria**, além de estados ausentes nas famílias atuais. O critério para criar uma família é haver interação, estrutura ou estados que não possam ser representados de forma clara por uma instância existente. Os nomes propostos abaixo não são componentes já publicados.

## O que falta primeiro

| Prioridade | Família proposta | Evidência no produto | Como validar o desenho |
| --- | --- | --- | --- |
| 1 | **Disclosure** | [Revisão de palpites](../../apps/activity/src/games/wordle/components/WordleReview.tsx#L27), [regras e histórico](../../apps/activity/src/games/blackjack/BlackjackGame.tsx#L261), [recordes](../../apps/activity/src/games/slots/SlotsGame.tsx#L475) e [seletor de jogo](../../apps/activity/src/features/rooms/components/RoomHeader.tsx#L96) | Aberto, fechado, foco e indisponível. Cabeçalho acionável inteiro, seta em grade, conteúdo substituível e altura variável. Testar dois painéis independentes antes de propor Accordion. |
| 1 | **SegmentedControl** | [Dificuldade, placar e série](../../apps/activity/src/games/pong/components/SettingsScreen.tsx#L106), [filtro de conquistas](../../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx#L184), [regras da sala](../../apps/activity/src/features/rooms/screens/RoomLobbyScreen.tsx#L268) e [valores predefinidos](../../apps/activity/src/games/slots/SlotsGame.tsx#L424) | Seleção exclusiva e persistente. Mostrar opção ativa, foco independente e opção bloqueada. Testar rótulos longos a 320 px e o caso sem predefinição ativa. Para filtros que quebram linha, permitir itens separados. |
| 2 | **ListItem** | [Participantes](../../apps/activity/src/features/hub/PlayingNow.tsx#L94), [salas](../../apps/activity/src/features/rooms/screens/RoomLobbyScreen.tsx#L214), [ranking](../../apps/activity/src/games/pong/components/CompetitiveScreen.tsx#L218), [pódio](../../apps/activity/src/games/trivia-quiz/components/LeaderboardScreen.tsx#L26) e [vitrine ordenável](../../apps/activity/src/games/wordle/components/WordleShowcaseEditor.tsx#L92) | Posição ou avatar opcional, título, descrição, valor e ações substituíveis. Testar nome truncado, destaque do usuário atual e linha sem ação. Evitar um botão dentro de outro ao oferecer ações independentes. |
| 2 | **Keycap** | [Teclado compartilhado](../../apps/activity/src/games/shared/keyboard/Keyboard.tsx), [estilos](../../apps/activity/src/games/shared/keyboard/keycap.css), [teclado local da corrida](../../apps/activity/src/games/wordle-race/components/WordleRaceBoard.tsx#L97) e [Forca](../../apps/activity/src/games/hangman/rendering/HangmanCanvas.tsx#L218) | Tecla curta, larga e com símbolo. Combinar repouso, pressionada e bloqueada com feedback de letra, sem fixar cores de um jogo no controle. Testar uma fileira inteira com Enter e apagar. |

## Ampliar famílias que já existem

| Família | Lacuna confirmada | Onde conferir |
| --- | --- | --- |
| Button | O estado Pressed do botão dura um gesto. Falta estado persistente ligado/desligado, além de ação discreta, envio pendente e exemplos só com ícone. Preservar a família única. | [Ferramentas de Slots](../../apps/activity/src/games/slots/SlotsGame.tsx#L442), [velocidade](../../apps/activity/src/games/blackjack/BlackjackGame.tsx#L237), [salvar](../../apps/activity/src/games/wordle/components/WordleSettingsScreen.tsx#L160), [limpar filtros](../../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx#L206) |
| Field | Busca vazia, com texto e limpar. Data e hora local com limites de largura. Usar o seletor nativo da plataforma quando aplicável. | [Busca no álbum](../../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx#L174), [busca na revisão](../../apps/activity/src/games/wordle/components/WordleReview.tsx#L190), [prazo](../../apps/activity/src/games/wordle/components/WordleChallengesPanel.tsx#L170) |
| Icon | Faltam símbolos para estatísticas, livro, conquistas, configurações, cadeado, estrela vazia e preenchida. Manter todos na propriedade Name. | [Atalhos](../../apps/activity/src/games/wordle/components/WordleBoard.tsx#L395), [bloqueio](../../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx#L284), [estrelas](../../apps/activity/src/games/slots/Records.tsx#L27) |
| Dialog | Falta mostrar conteúdo longo rolável, título com ícone, retorno interno e apresentação inferior no celular. Preservar a mesma estrutura de foco e fechamento. | [Detalhe](../../apps/activity/src/games/wordle/components/WordleAchievementDetail.tsx#L131) e [lista de usuários](../../apps/activity/src/features/hub/PlayingNow.tsx#L40) |
| Progress | As amostras atuais são segmentadas. Faltam proporção contínua, contagem regressiva e urgência com tempo legível. | [Pergunta cronometrada](../../apps/activity/src/games/trivia-quiz/components/QuestionScreen.tsx#L68) e [progresso de conquista](../../apps/activity/src/games/wordle/components/WordleAchievementDetail.tsx#L233) |
| Card | Faltam estado bloqueado e exemplo compacto de coleção. Diferenciar selecionado, indisponível e informação oculta. | [Coleção](../../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx#L261) e [álbum](../../apps/activity/src/games/wordle/components/WordleAlbumScreen.tsx#L121) |

## Documentar em Exemplos

| Padrão | Peças e comportamento | Evidência |
| --- | --- | --- |
| Abas | Mostrar troca entre painéis com foco e seleção independentes. Validar navegação por setas se adotado o padrão de abas. A tela atual usa botões pressionáveis. | [Competitivo](../../apps/activity/src/games/pong/components/CompetitiveScreen.tsx#L165) |
| Ajuste numérico | Button com Minus e Plus, valor corrente e limites. Testar mínimo, máximo, saldo insuficiente e interação bloqueada. | [Aposta](../../apps/activity/src/games/slots/SlotsGame.tsx#L398) |
| Paginação | Dois Button e indicador textual anunciado. Ocultar para uma página e desabilitar os extremos. | [Revisão](../../apps/activity/src/games/wordle/components/WordleReview.tsx#L216) |
| Tabela expansível | Cabeçalho, valores tabulares, Disclosure e busca paginada. Preservar semântica de tabela no código. Há um único uso de table. | [ReviewTable](../../apps/activity/src/games/wordle/components/WordleReview.tsx#L101) |
| Carregamento, vazio e recuperação | Combinar Panel, texto, Progress indeterminado, Alert e Button. Distinguir coleção vazia, filtro sem resultado e falha com nova tentativa. | [Conexão](../../apps/activity/src/games/shared/shell/ConnectingScreen.tsx), [álbum](../../apps/activity/src/games/wordle/components/WordleAlbumScreen.tsx#L80), [bingo](../../apps/activity/src/games/wordle/components/WordleBingoPanel.tsx#L58) |
| Sobreposição | Documentar resultado sobre o tabuleiro e bloqueio de interações no fundo. Usar Dialog somente quando a interação for modal. | [Cartas](../../apps/activity/src/games/cards/components/CardTable.tsx#L421), [Snake](../../apps/activity/src/games/snake-game/components/SnakeBoard.tsx#L291) e [Pong](../../apps/activity/src/games/pong/components/PongBoard.tsx#L836) |
| Distribuição | Barras com escala comum, quantidade em texto e categoria zero. Não tratar como conclusão de tarefa. | [Estatísticas](../../apps/activity/src/games/wordle/components/WordleStatsPanel.tsx#L95) |
| Preferências | Rótulo, descrição e Switch ou Checkbox. Mostrar grupo exclusivo com Radio. | [Preferências do Pong](../../apps/activity/src/games/pong/components/SettingsScreen.tsx#L93), [sala](../../apps/activity/src/features/rooms/components/RoomHeader.tsx#L82) |

## Limites de escopo

- O único controle deslizante nativo está no [Playground de Slots](../../apps/activity/src/games/slots/Playground.tsx#L94), [carregado somente em desenvolvimento](../../apps/activity/src/games/slots/SlotsGame.tsx#L44). Não priorizar Slider para o produto com base nesse uso.
- [CurrentRow](../../apps/activity/src/games/wordle/components/CurrentRow.tsx#L23) recebe letras em células com foco e colagem próprios. Manter a grade de palpites, as cartas, peças, rolos e alavanca nos kits de jogo. O painel minimizado pertence à [integração com Discord](../../apps/activity/src/platform/discord/ActivityMinimizedOverlay.tsx).
- O [Banner](../../apps/activity/src/shared/achievements/AchievementBannerCard.tsx) cobre a notificação transitória. Alert cobre o aviso embutido. Não há evidência de que seja preciso criar outra família Toast para o mesmo uso.

## Como foi verificado

Leitura estática pela árvore sintática do TypeScript em 141 arquivos TSX de `apps/activity/src`, excluindo testes e specs. Foram contadas 1.610 aberturas JSX, incluindo componentes React. A análise separou tags reais de texto em seletores e verificou o contexto de estilos, controles nativos e handlers. O [índice por arquivo](index.md) localiza as tags mais frequentes. O [mapa de controles](controles.md) detalha os tipos e os pontos de uso.

O arquivo DS foi consultado diretamente no Penpot. Famílias encontradas em ordem alfabética incluem Alert, Avatar, Badge, Banner, Button, Card, Checkbox, Dialog, Field, Icon, MenuItem, Panel, Progress, Radio, Select, Stat, Switch e Toolbar. A existência de uma família no design não comprova adoção no React.

A contagem inclui ferramentas de desenvolvimento e JSX condicional. Não mede instâncias em execução. A revisão não exercitou o Discord, todas as combinações de tema e permissão, nem todas as interações desenhadas dentro dos 16 elementos canvas.
