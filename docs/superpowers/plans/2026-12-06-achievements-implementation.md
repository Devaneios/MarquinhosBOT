# Achievements — implementation plan

**Goal:** Executar o escopo validado de acabamento da Activity e de anúncios de
vitória, preservando os componentes reais e fazendo commits por entrega.

**Architecture:** Extrair o detalhe e as estatísticas atuais para componentes
reutilizados no tabuleiro e na coleção. Manter o banner existente e acrescentar
interação/pausa. Persistir atribuição e entrega dos anúncios antes de integrar
o cartão ilustrado ao bot, sem inferir origem pelo horário do desbloqueio.

**Tech Stack:** React, TypeScript, Bun, PostgreSQL/Drizzle e renderizadores
existentes do bot. Sem novas dependências.

**Spec:** [Design validado](../specs/2026-12-06-achievements-acabamento-design.md).

## Global constraints

- Mockups são ilustrativos; não copiar suas diferenças para o produto.
- Preservar arte, efeitos e animações atuais do banner.
- Comandos de consulta, vitrine, catálogo e ativação em produção ficam fora.
- Alterar contratos e guias junto de qualquer mudança HTTP/realtime.
- Não migrar nem publicar em produção; migrations aditivas serão verificadas
  em bancos descartáveis de teste.

## Review focus

- Foco do detalhe, preservação do rascunho e abertura após revelação.
- Filtros não revelam secretas nem alteram denominadores da coleção.
- Pausa preserva o tempo restante e não perde avisos da fila.
- Atribuição exclui feitos antigos reconciliados e inclui os obtidos antes da vitória.
- Reenvio/edição preservam uma única mensagem, anexos e resultado existentes.

## Etapas e checkpoints

- [x] 0. Commitar o escopo, glossário e plano; estabelecer baseline dos testes.
- [x] 1. Extrair detalhe/estatísticas reais; implementar álbum, filtros, modelos
      e membros. Verificar testes da coleção e tipos da Activity; commit.
- [x] 2. Integrar detalhe e estatísticas ao tabuleiro; acrescentar ação, limites
      e pausa ao banner existente. Verificar testes de estado/integração e tipos;
      commit preservando o CSS visual existente.
- [x] 3. Atribuição persistente por partida e entrega/edição recuperável de
      anúncios. Migrations, contratos, API e testes em PostgreSQL isolado; commit.
- [x] 4. Cartão de colagem com arte local; bot envia resultado e conquistas na
      mesma mensagem e edita entregas atrasadas. Testes de imagem e entrega; commit.
- [x] 5. Revisão de escopo e padrões, inspeção desktop/celular, testes dos
      pacotes afetados, tipos, lint, build da documentação e registro final; commit.

## Responsabilidades

- Coleção: `WordleAchievementsScreen`, `WordleAchievementDetail`,
  `WordlePatternDisplay`, `WordleStatsPanel`, `WordleStatsScreen`, testes e locale.
- Tabuleiro/banners: `WordleBoard`, componentes compartilhados de banners,
  testes e mudanças mínimas de layout/CSS necessárias à integração.
- Backend: contratos, schema/migrations, atribuição, entrega e testes da API.
- Bot: renderização da colagem, envio/edição e adaptação dos chamadores.

Interface de integração da Activity: `WordleAchievementDetail({ achievementId,
achievements, onClose })`; `WordleStatsPanel({ stats })`;
`WordleStatsScreen({ stats, onBack })`. `stats` aceita null durante carregamento.
O componente de detalhe congela banners enquanto estiver montado e contém
foco; quem o abre suspende a entrada do tabuleiro.

## Registro de execução

Branch: `codex/achievements-finish`. Apenas documentos desta conversa estavam
pendentes ao iniciar; alterações de produto serão verificadas por etapa.

- Escopo e baseline: `38ec4d90`.
- Álbum/detalhes/estatísticas: `1b96aabc`.
- Tabuleiro e banners: 348 testes da Activity passaram, 10 integrações opcionais
  sem banco foram puladas; as mesmas 10 integrações passaram separadamente com
  PostgreSQL descartável. Tipos aprovados. Inspeção em 390 px e 1280 px confirmou
  detalhe sobre o board, estatísticas pós-vitória, foco de retorno e banner real.
  A pausa preserva relógios e playheads CSS/canvas; resize não reinicia a saída.
- Ajuste visual final: álbum ocupa a largura disponível e nomes longos quebram
  dentro do cartão no celular.

- Backend: atribuição por sessão, migration 0036 e quatro rotas autenticadas de
  entrega. Testes focados de atribuição/claims/contratos e migration passaram em
  PostgreSQL descartável; paridade HTTP mantém o golden Express e verifica
  explicitamente as quatro adições Nest (4 testes, 467 assertions).
- Activity: commit `bb34b776`. A partida de inspeção visual também confirmou
  persistência real do acerto, desbloqueio e XP no banco de teste.

- Backend commit: `a2de6ed9`; suíte completa da API: 1.820 testes, zero falhas.
- Bot: 273 testes completos e 18 testes focados finais passaram; tipos e lint
  aprovados. Build produziu os executáveis e empacotou as 112 artes PNG locais.
  Colagem PNG inspecionada, com nomes, raridade e XP dentro de cada adesivo.

- Bot commit: `22ad3dcb`.

### Verificação final

- API: 1.820 testes / 210 arquivos, zero falhas; tipos, ESLint e build aprovados.
- Bot: 273 testes completos, 18 focados finais, tipos, ESLint e build aprovados.
- Activity entregue: 348 testes, 10 integrações opcionais puladas na suíte sem
  banco; as 10 passaram na execução com PostgreSQL. Tipos e build da versão
  commitada aprovados. Oxlint sem erros, com avisos de Fast Refresh e efeitos.
- Visual: componentes reais em 390 px e 1280 px; álbum, detalhe, estatísticas,
  vitória real via WebSocket, retorno de foco, banners atuais e colagem PNG.
- Docs: build Starlight/contratos/referências e links aprovado; permanece o aviso
  já existente de sitemap sem `site`. `git diff --check` aprovado.
- Migration executada somente em PostgreSQL descartável. Nenhum push, deploy,
  envio real ao Discord ou alteração da flag de produção foi realizado.

### Alterações paralelas preservadas

Após `bb34b776`, apareceram alterações externas ao trabalho deste chat em
`AchievementBanners.tsx` e novos arquivos `AchievementBannerCard.tsx`,
`bannerFragments.ts`, `bannerParticleAnimator.ts`, `useBannerCardLifecycle.ts` e
`useBannerQueue.ts`. Esses arquivos não foram incluídos nos commits seguintes.
O build observado durante a refatoração apontou erros de tipos nesses arquivos.
Para verificar a entrega sem sobrescrevê-los, o build final da Activity usou uma
cópia temporária dos arquivos de `HEAD` com as dependências locais existentes.
A validação dessa refatoração paralela continua pertencendo ao trabalho que a
introduziu. O banco e o servidor visual descartáveis foram encerrados.

### Correção da refatoração dos banners

A pedido do usuário, a refatoração paralela foi incorporada e corrigida:

- `enum`s substituídos por constantes e uniões compatíveis com
  `erasableSyntaxOnly`; contexto de canvas validado antes de criar o callback.
- Restaurada a ordem aritmética original da onda de dissolução: a reorganização
  alterava arredondamentos e adiantava algumas partículas em 16 ms.
- Comparação direta com o renderizador anterior passou para quatro raridades,
  repouso/dissolução e dois tamanhos. Seus frames foram preservados em fixture
  de regressão. O renderizador duplicado anterior foi removido; os testes de
  pausa passaram a exercitar o módulo novo.
- Refs retornadas diretamente pelo hook, eliminando os três avisos novos de refs.
- Fila, pausa, retorno após resize e efeitos reais conferidos no navegador em
  desktop/celular, sem erros no console. CSS e paletas preservados.
- Activity: 349 testes passam, 10 integrações com banco opcionais puladas nesta
  correção restrita ao cliente. Typecheck e build passam no checkout atual.

### Separação de constantes, tipos e estilos

A pedido do usuário, o módulo dos banners passou a concentrar configurações em
`constants.ts`, tipos/interfaces em `types.ts` e classes/estilos dinâmicos em
`bannerStyles.ts`. O CSS e os keyframes foram movidos de `global.css` para
`banners.css`, importado pela folha global. Paletas continuam em seu arquivo
próprio. Componentes e hooks consomem essas fontes sem reexportações intermediárias.

A comparação do CSS confirmou conteúdo idêntico desconsiderando formatação.
Passaram os 349 testes da Activity (incluindo os frames de regressão), typecheck,
build e diff check. Oxlint mantém os avisos anteriores de efeitos/Fast Refresh,
sem erros. Nenhum comportamento, tempo, cor ou regra de fila foi alterado.

### Organização dos hooks

Os nove hooks dos banners foram movidos para `hooks/`, cada um em seu arquivo:
publicação, pausa, fila, breakpoint, ciclo de vida, interação, timer, partículas
e pausa de animações nativas. Contextos compartilhados ficam em `contexts.ts`.
Componentes e chamadores importam os hooks diretamente, sem definições ou
reexportações nos arquivos de componentes. Extração sem mudança de comportamento.

Typecheck, build e os 349 testes da Activity passaram; as 10 integrações com banco
continuam opcionais nesta reorganização do cliente. Oxlint não apresenta mais
os avisos de Fast Refresh nos componentes de banners; mantém os avisos de efeitos.
