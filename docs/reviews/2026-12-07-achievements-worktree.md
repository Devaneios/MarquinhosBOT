# Review estático da worktree de achievements

Base: `main` (merge-base `331aaee6`) até `9290f012`, mais as correções locais
descritas abaixo. Não foram executados builds, testes, browser ou benchmarks.
Severidades descrevem consequências inferidas dos caminhos do código; não são
alegações de reprodução em runtime. P2: corrigir antes do aceite do fluxo;
P3: manutenção ou apresentação com impacto menor.

## Achados ainda abertos

### 1. P2 — Uma escrita externa vencida pode substituir uma revisão confirmada

`apps/bot/src/commands/games/deliverTermoWin.ts:166` e
`apps/api/src/modules/wordle/gameplay/wordle-global-announcement.service.ts:343`.
A reivindica R1 e começa uma atualização; a operação demora além dos 120 segundos
do lease. B reivindica R2, edita e confirma. A então conclui a edição antiga.
O acknowledgement de A é rejeitado, mas a mensagem já foi sobrescrita. O banco
continua dizendo que R2 foi entregue e `pendingDeliveries` não volta a editá-la.
O fencing implementado cobre a confirmação no banco, não a escrita no Discord.
Verificar lease imediatamente antes da escrita reduz a janela, mas não elimina
a corrida com uma operação externa já em andamento. A solução precisa garantir
convergência após uma escrita vencida, além de coordenar os escritores.

Lacuna: testes verificam tokens expirados no banco e falhas de acknowledgement,
mas não intercalam dois escritores externos com revisões distintas.
Regressão: bloquear a edição A, vencer seu lease, completar B, liberar A;
exigir conteúdo final R2 ou invalidação persistente que provoque sua correção.

### 2. P2 — Preparação que falha antes do envio vira entrega irrecuperável

`apps/bot/src/commands/games/deliverTermoWin.ts:175` e
`apps/bot/src/commands/games/announceTermoWin.ts:71`.
O transporte chamado de `send` também prepara a imagem. Uma exceção no renderer
acontece antes de qualquer requisição ao Discord, mas é classificada como
`uncertain`. Todas as próximas tentativas procuram uma mensagem inexistente e
recusam enviar. Separar a preparação do payload da escrita permite classificar
essa falha como `retry` sem enfraquecer a prevenção de duplicatas.

Lacuna: o fake de transporte transforma toda rejeição de send em falha ambígua;
os testes de anúncio só cobrem renderização bem-sucedida.
Regressão: renderer falha na primeira preparação e funciona na segunda; exigir
release retry e exatamente um envio posterior. Timeout durante a chamada ao
Discord deve continuar uncertain.

### 3. P2 — Pendentes sem progresso podem monopolizar o lote

`apps/api/src/modules/wordle/gameplay/wordle-global-announcement.service.ts:238`.
As sessões são ordenadas sempre por data/usuário e o resultado corta em 100.
Entregas incertas sem recuperação positiva voltam imediatamente a pendente.
Com 100 delas, os mesmos registros ocupam todos os polls e vitórias seguintes
não chegam ao Bot até aquelas datas saírem da janela de sete dias. A proteção
contra duplicação deve ser mantida, mas a seleção precisa de justiça entre
entregas, por exemplo agendamento da próxima tentativa ou rotação persistente.

Regressão: 100 entregas antigas incertas e uma nova elegível; a nova precisa
ser selecionável sem resolver as antigas. Testes atuais limitam a janela de
datas, mas não verificam progresso depois do limite de lote.

### 4. P2 — A ação do banner pode sobreviver ao responsável por executá-la

`apps/activity/src/games/wordle/components/WordleBoard.tsx:219`.
A fila global de `AchievementBanners` está fora do router. A ação publicada
fecha sobre estado local do board. Ao navegar para o hub, o jogo desmonta e
os banners permanecem, inclusive os ainda na fila; o botão chama a instância
antiga e não abre o detalhe. Retornar ao jogo não substitui esses callbacks.
O contrato de publicação precisa definir ownership/cancelamento das ações ou
encaminhá-las para um responsável que sobreviva à navegação.

Regressão: publicar mais conquistas que os slots, sair do jogo e retornar;
nenhuma ação restante pode apontar para um board desmontado.

### 5. P2 — Atribuição relê históricos mesmo sem conquista nova

`apps/api/src/modules/wordle/progression/wordle-global-achievement.service.ts:399`.
`alreadyUnlocked` inclui apenas concessões legadas. IDs globais já concedidos
continuam em `definitions`; o novo cálculo contrafactual roda antes de o
`ON CONFLICT DO NOTHING` eliminar inserções repetidas. Para cada fonte pendente,
duas chamadas de `getStats` leem recibo, sessões e carryover completos, enquanto
o advisory lock por usuário está mantido. O coordenador também pode chamar a
avaliação por tentativa pendente, repetindo o trabalho sobre fontes já vistas.
O número de consultas cresce pelo desenho do código; não foi medido impacto
de latência nesta revisão.

Primeiro filtrar concessões globais existentes. Depois separar atribuição pura
de I/O: carregar o histórico uma vez e calcular os prefixos necessários em
memória. Isso permite testar atribuição sem fabricar um grande grafo de mocks
de consultas e mantém o lock concentrado no trabalho necessário.

Regressão: usuário com os IDs elegíveis já concedidos não executa atribuição
contrafactual; várias tentativas da mesma sessão não repetem leituras completas
por tentativa. Preservar os casos existentes de legado e avaliação atrasada.

### 6. P3 — Resize durante pausa não atualiza a geometria das partículas

`apps/activity/src/shared/achievements/hooks/useBannerParticleEffect.ts:34`.
O ResizeObserver ignora mudanças enquanto pausado. Na retomada, o hook apenas
continua o controller anterior. O observer já observou a dimensão nova, então
não precisa notificar novamente. Girar o celular com detalhe aberto pode
retomar canvas e faíscas com dimensões antigas. Registrar geometria suja durante
a pausa e reconciliá-la na retomada, preservando a política de playhead.

Regressão: pausar, alterar dimensões e disparar observer, retomar sem novo
resize; verificar geometria atualizada e tempo de vida preservado. Fixtures
determinísticas atuais usam dimensões fixas e não cobrem essa transição.

## Correções locais feitas nesta revisão

- **P2, hit testing dos banners:** `banners.css` restaurava pointer-events só
  nos botões. O corpo continuava transparente a eventos, apesar dos handlers
  de hover/toque no ancestral. Agora o motion ativo recebe eventos; inert
  continua protegendo saída, estacionamento e pausa global. Validar com mouse
  sobre texto/emblema e toque mantido no corpo, fora dos botões. Os testes com
  fireEvent na linha não simulam hit testing e por isso não pegavam a falha.
- **P2, detalhe sem item selecionado:** o detalhe retornava null depois de uma
  atualização remover a conquista, mas mantinha captura de teclado e body
  overflow, enquanto o board mantinha input desabilitado e fila pausada.
  Agora solicita fechamento ao responsável. Adicionado teste que remove o
  catálogo durante o detalhe e exige fechamento e restauração do overflow.
  O teste foi escrito, não executado.
- **P3, configuração duplicada:** o parser HTML ganhou um MAX_LINKS próprio,
  enquanto o fetcher continuava exportando outro para consumidores e testes.
  Agora o parser define e o fetcher reexporta o mesmo binding. Usar o teste
  existente de excesso de links de `apps/api/tests/tools/fetchUrl.test.ts`.

## Qualidade e coerência das extrações

Cards e o reducer de achievements preservam transições sem distribuir estado
por helpers que precisem conhecer o componente inteiro. Frontier reúne uma
política coesa de deduplicação/profundidade/ordenação. Parser separa transformação
de rede e segurança. Maze mantém projeção pura e transações no serviço.
Admin preserva o router e autorização; prompts seguem seus consumidores reais.
Essas separações têm benefícios observáveis na interface e no local de mudança.

Os pontos fracos são ownership entre ciclos de vida e a fronteira de efeitos
externos: callback do board retido no provider global; API e Discord com noções
diferentes de entrega confirmada; preparação e escrita misturadas no transporte;
atribuição com persistência e reanálise histórica no mesmo bloco. Criar mais
arquivos de types/constants não resolveria esses problemas de responsabilidade.

O OpenAPI preserva operation IDs por um caso especial para wordle no scanner
genérico. Não há quebra atual identificada, mas futuras divisões de famílias
precisam de uma política explícita para não mudar IDs por causa do filesystem.
O reagendamento assíncrono após shutdown no scheduler de quarta-feira já existia
antes do diff; não foi tratado como regressão desta branch.

## Cobertura e validação delegada ao usuário

Leitura estática de produção alterada em Activity (telas, estado, filtros,
modelos, foco, estilos, todos os hooks e animator de banners), Bot (anúncio,
colagem, entrega, admin e schedulers), API (atribuição/histórico/entrega,
controllers, parsing, pesquisa e maze), contratos, schema/migração e backups.
Os testes afetados foram lidos para distinguir cenários cobertos de interfaces
que mocks simplificam. Metadados gerados da migração foram tratados como saída,
sem alegar revisão semântica de cada linha do snapshot.

Para as correções locais: executar o arquivo WordleAchievementDetail.test.tsx
com o setup DOM normal da Activity e o caso existente de excesso de links em
fetchUrl.test.ts. No browser, conferir corpo do banner, saída/inert, fila
estacionada e pausa global. Os cenários de regressão de cada achado aberto acima
definem o comportamento exigido antes de implementar suas soluções. Não foi
solicitada uma nova rodada ampla de builds ou testes para esta revisão.
