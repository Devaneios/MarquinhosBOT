# Acabamento dos achievements — escopo e design

Atualizado em 06/12/2026. **Escopo validado pelo usuário.** Mockups em revisão;
a validação do escopo não equivale à aprovação das composições visuais finais.
Nenhuma implementação de produto foi feita nesta etapa.

### Autoridade dos mockups e preservação do produto existente

Esclarecimento solicitado pelo usuário após explorar os cenários: os mockups
são exemplos para discutir as alterações especificadas, não uma reprodução
fiel nem uma proposta de substituir tudo que mostram. Diferenças visuais ou
funcionais não descritas no escopo validado não se tornam requisitos.

Na implementação, o produto atual é a base. Preservar o que já funciona e
alterar somente os pontos explicitamente acordados. O banner do protótipo foi
recriado de forma simplificada e está diferente do real: não transplantar sua
aparência para o jogo. Reutilizar o banner existente, acrescentando a ação,
os limites responsivos e o controle de pausa/fila acordados.

O mesmo vale para cabeçalhos, navegação, animações, teclado, feedback do
tabuleiro e demais elementos ilustrativos. Dados fictícios, controles de
revisão, controles desativados e simplificações do protótipo não autorizam
alterações no produto. Qualquer necessidade real de mudar algo além da spec
deve ser apresentada separadamente, antes de incorporá-la ao escopo.

## Objetivo e limites

Melhorar a apresentação e a consulta das conquistas na Activity e celebrá-las
nos anúncios automáticos de vitória. A publicação pública permanece vinculada
à vitória para incentivar a pessoa a resolver a palavra e mostrar os feitos.

Textos e ambiguidades do catálogo, validação para produção e ativação já estão
sendo conduzidos pelo usuário. Esta spec não muda IDs, condições, raridades,
valores de XP ou propriedade das conquistas, nem autoriza deploy ou migração.
As artes aprovadas serão reutilizadas.

Consulta por comando, cartão individual no comando e correção do total de XP
desse resumo ficam em espera. A vitrine continua indefinida. Não remover,
redesenhar ou liberar esses recursos por consequência desta spec. O álbum
pessoal descrito aqui é a coleção de conquistas, não o álbum comunitário.

## 1. Anúncio automático de vitória e conquistas

### Comportamento decidido

- Mesma mensagem, com embed do resultado e outro embed próprio das conquistas.
- O segundo embed contém um cartão ilustrado agrupando todos os novos
  desbloqueios da partida, inclusive os anteriores ao palpite vencedor.
- Sem novos desbloqueios da partida, enviar somente o resultado da vitória.
- Sem vitória, exibir somente os banners da Activity. Não publicar conquista
  separadamente nem criar um anúncio de fechamento do dia para esse caso.
- Excluir feitos antigos recuperados por reconciliação. A data de concessão
  sozinha não demonstra que a conquista pertence à partida anunciada.
- Se a avaliação terminar depois do anúncio, acrescentar ou atualizar o embed
  de conquistas na mesma mensagem. Não criar outra mensagem por esse atraso.

### Direção visual decidida

Colagem de figurinhas: cada conquista reúne emblema, nome, raridade e XP.
Posições irregulares, tamanhos variados e pequenas sobreposições; não usar
lista vertical nem emblemas com legendas soltas. Não há requisito aprovado de
ordenar por raridade. Não incluir condições, descrições completas ou evidência
do tabuleiro no cartão. Explicações ficam na Activity.

Alternativas discutidas: lista vertical foi rejeitada por não corresponder à
expressão visual desejada; explosão de emblemas foi preterida pela colagem.
O posicionamento final, as inclinações e o tratamento de lotes grandes precisam
ser apresentados em mockup. Não ocultar conquistas para fazer o layout caber.
Arte indisponível não impede a mensagem: usar fallback ou deixar o espaço
vazio e preservar as informações. Nunca imprimir caminho de arquivo.

### Viabilidade e integração

A documentação oficial permite até dez rich embeds e limita a soma dos textos
dos embeds da mensagem a 6.000 caracteres. Dois embeds são suportados:
[Discord — Message resource](https://github.com/discord/discord-api-docs/blob/main/developers/resources/message.mdx).

O envio atual em `apps/bot/src/commands/games/announceTermoWin.ts` recebe apenas
palpites e tentativas. A integração precisará de atribuição persistente dos
novos desbloqueios à partida, acesso posterior ao destino da mensagem para
atualizá-la e tratamento de falhas/repetições. Não basta buscar todas as
conquistas obtidas pelo jogador ou filtrar por horário de concessão.

Propostas técnicas para o plano, não novas escolhas de produto: manter uma
composição estável ao repetir o mesmo anúncio; preservar os embeds e anexos
existentes ao editar; não duplicar mensagens em uma nova tentativa de envio.
Se a mensagem original deixar de existir, não substituí-la automaticamente por
um anúncio independente de conquistas. Definir no plano a recuperação quando
um envio tiver resultado incerto e o período de atualização após a virada.

### Aceite

1. Figura obtida na terceira tentativa e vitória na sexta: incluir a figura.
2. Sem vitória: nenhum anúncio público de conquista, mesmo ao terminar o dia.
3. Reconciliação de feito antigo: não incluí-lo na vitória atual.
4. Vários desbloqueios: todos no cartão do embed próprio da mesma mensagem.
5. Avaliação atrasada: atualizar a mensagem original sem duplicar o resultado.
6. Falha de uma arte: preservar o conteúdo legível e o envio.

## 2. Banners da Activity e abertura do detalhe

- Ação explícita “Ver conquista” abre o detalhe diretamente sobre o tabuleiro,
  sem navegar até a coleção.
- Durante a revelação das letras, guardar a intenção de abertura e executá-la
  assim que a revelação terminar. Expirar o banner não cancela o clique.
- Até dois banners simultâneos no celular e três no desktop. Excedentes ficam
  na fila; não descartar desbloqueios por falta de espaço.
- Enquanto um detalhe estiver aberto, congelar os tempos e a fila dos banners.
  Ao fechar, retomar do ponto em que pararam, sem reiniciar nem consumir os
  avisos restantes. Novos avisos podem entrar na fila sem aparecer sobre o detalhe.
- Pausar o desaparecimento durante foco de teclado, mouse sobre o banner ou
  toque pressionado, conforme a recomendação aceita na última rodada.

A alternativa de ir à coleção foi preterida para preservar o contexto da
partida. Abertura imediata durante o giro das letras foi preterida para não
cobrir o resultado da jogada. O usuário escolheu dois banners no celular em
vez da recomendação inicial de um.

### Interação e aceite

- O detalhe recebe foco e contém Tab/Shift+Tab; Escape e o controle de fechar
  o dispensam. Interagir nele não altera rascunho nem envia palpite ao fundo.
- Fechar sobre o jogo conserva a partida e devolve foco a um controle válido
  do tabuleiro; não depender do banner ainda existir.
- Pela coleção, devolver foco ao emblema de origem e preservar filtros/rolagem.
- Durante consulta longa, nenhum banner restante expira escondido.
- Preservar a estética de raridade, som configurável e movimento reduzido já
  existentes; a spec acrescenta interação e controle da fila, não exige uma
  nova identidade visual para o banner.

## 3. Estatísticas separadas e pós-vitória

- Tela própria, separada da coleção, acessível por botão no cabeçalho junto
  de conquistas e configurações, antes e depois de resolver o dia.
- Conteúdo completo: jogos, vitórias, percentual de acertos, sequência atual,
  melhor sequência e distribuição de tentativas.
- Após acertar e terminar a revelação, esconder o teclado e apresentar o mesmo
  conteúdo abaixo do tabuleiro. Manter o tabuleiro e permitir rolagem.
- Voltar da tela de estatísticas não perde rascunho ou partida.

A alternativa de estatísticas recolhidas na coleção foi rejeitada. A pessoa
que abre conquistas deve chegar às conquistas, sem atravessar estatísticas.
Dados ausentes ou carregando não devem ser apresentados como zero definitivo.

## 4. Álbum pessoal, filtros e ordenação

- Grade de emblemas por família, com nome e indicação de obtida/bloqueada.
  Descrição, XP e demais informações ficam no detalhe.
- Abrir com todas as famílias. No topo: família, estado (todas/obtidas/
  bloqueadas), raridade e busca por nome. Filtros combináveis e “Limpar filtros”.
- Manter progresso total e por família baseado na coleção inteira, distinguindo
  quantidade de resultados quando necessário. Filtrar não muda o denominador.
- Bloqueadas: arte em cinza, nome legível e cadeado. Obtidas: arte colorida.
  Secretas bloqueadas: interrogação e nome genérico, sem revelar o segredo por
  busca, tooltip ou texto acessível.
- Estados distinguíveis sem depender apenas de cor.
- Marcos em progressão crescente; letras e números em ordem natural; demais
  conquistas seguem ordem do catálogo. Desbloquear não muda a posição relativa.
- Sem resultados, explicar o estado e oferecer limpar filtros.

A grade foi escolhida em lugar dos cartões em linhas. A proposta de iniciar
com uma família por vez foi substituída por todas com filtros no topo.
A colagem do anúncio não determina a organização do álbum.

## 5. Detalhe de conquista, modelos e coleções

- Emblema em 64 px, com ampliação uniforme da arte nativa de 16 px.
- Para desenho obtido, primeiro “Seu desenho”, com data da partida e células
  da figura destacadas; depois “Como desenhar”, com os modelos aceitos.
- Se ainda não obtido, mostrar diretamente os modelos.
- Obtida sem evidência: manter o desbloqueio e informar “O desenho desta
  conquista não está disponível”. Não reconstruir um tabuleiro fictício nem
  usar um modelo como se fosse o registro pessoal.
- Uma versão de modelo por vez, com seletor de versão, alternância verde/
  amarelo, dimensões e orientações permitidas. Consultar outro modelo não
  modifica a evidência pessoal.
- No detalhe de uma coleção, grade dos membros obtidos/bloqueados. Selecionar
  um membro abre seu detalhe e permite voltar à coleção, sem empilhar modais.
- Distinguir alvo parcial de totalidade: cinco letras são cinco entre as
  disponíveis. A grade de membros não muda o alvo nem recalcula o progresso
  por uma regra nova.

A evidência pessoal foi priorizada em vez da sequência de modelos. O seletor
substitui a exposição simultânea de todas as versões em ambas as cores.

## Glossário

Termos de apresentação estão em [CONTEXT.md](../../../CONTEXT.md): banner de
conquista, anúncio automático, álbum pessoal, emblema, modelo e seu desenho.
Nenhuma decisão desta entrevista exige ADR: são mudanças reversíveis de
apresentação e interação, sem uma nova escolha arquitetural irreversível.

## Mockups e passagem para o plano

Antes de implementar, revisar composições concretas de:

1. Colagem com uma, algumas e muitas conquistas, incluindo nome longo.
2. Álbum em tela estreita e desktop, filtros e estados dos emblemas.
3. Detalhe com desenho próprio, modelos, ausência de evidência e membros.
4. Estatísticas em tela própria e abaixo do resultado no celular.
5. Dois banners no celular, três no desktop e acesso ao detalhe.

O plano deve verificar atribuição da partida, recuperação de envio/edição e
reutilização dos componentes de estatísticas e detalhe. Escolhas técnicas
rotineiras ficam com o implementador; não inferir regra de produto a partir
de uma limitação do código existente.

Se houver mudança em HTTP, eventos, comandos ou ambiente, atualizar contratos,
metadados e guias no mesmo diff, conforme AGENTS.md. Validar documentação com
`pnpm --filter @marquinhos/docs build`. Testes devem cobrir os cenários de aceite
com foco em atribuição, atraso, fila, foco e preservação da partida; inspecionar
visualmente a composição em desktop e celular.
