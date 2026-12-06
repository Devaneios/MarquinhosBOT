# Fechamento dos achievements do Terminhos

> Inventário inicial. O escopo definido com o usuário está consolidado em
> [Acabamento dos achievements — escopo e design](superpowers/specs/2026-12-06-achievements-acabamento-design.md).
> Em caso de divergência, consultar essa spec. As recomendações abaixo não
> equivalem a decisões aprovadas.

## Trabalho complementar: lacunas de acabamento

Revisão adicional após esclarecimento do escopo: textos, ambiguidades do
catálogo e validação de produção já estão sendo conduzidos pelo usuário.
O trabalho a organizar é o que pode passar despercebido, incluindo o visual.
As etapas mais abaixo ficam como referência anterior, não como nova fila.

Inspeção visual realizada com os componentes reais e catálogo atual em uma
página temporária, com dados simulados de propriedade, XP, progresso e
estatísticas; sem backend, vitrine ou cosméticos. Foram observados o tamanho
estreito do navegador e desktop de 1280×800. Arquivos temporários removidos.

| Prioridade | Trabalho | Evidência e efeito | Critério de conclusão |
| --- | --- | --- | --- |
| 1 | Corrigir ícones no texto do Discord | `recentLine`, `goalLine`, título do detalhe e vitrine do canvas interpolam `icon` como texto. Os ícones atuais são caminhos `/achievements/*.png`; o caminho vai para a mensagem ou imagem no lugar da arte. Confirmado por leitura, sem envio ao Discord. | Nenhum caminho de arquivo aparece ao jogador; usar imagem onde suportado e texto/emoji apropriado nos demais lugares. |
| 1 | Corrigir foco do modal | Ao abrir Escadinha, a árvore de acessibilidade ainda aponta o botão da lista como foco; o modal implementa Escape, mas não move nem contém o foco. | Abrir leva o foco ao detalhe; Tab permanece nele; fechar devolve o foco à conquista e preserva a posição da lista. |
| 2 | Trazer a coleção para a primeira tela | No tamanho estreito, estatísticas e distribuição consomem quase toda a tela antes da primeira conquista. Desktop mantém os dois painéis em uma coluna de largura limitada, deixando grande espaço lateral. | Resumo compacto ou estatísticas recolhíveis; conquistas visíveis cedo no celular e composição intencional no desktop. |
| 2 | Dar navegação às 17 famílias | Há somente filtros de estado; os 112 itens são linhas extensas e consecutivas. Chegar a formas/gestos exige percorrer famílias anteriores. | Acesso direto por família e retorno previsível à posição anterior; decidir se busca é necessária depois disso. |
| 2 | Organizar variações de desenho | Escadinha exibe dez modelos em sequência, repetindo verde/amarelo para cinco máscaras. No celular, o modal precisa rolar antes de alcançar o estado final. A evidência pessoal, quando existe, vem depois de todas as prévias. | Evidência obtida ganha prioridade; variações ficam selecionáveis/recolhíveis, com dimensões claras e sem duplicação obrigatória por cor. |
| 2 | Explicar o que falta nas coleções | O detalhe recebe somente um contador, como 5/26, sem listar as letras já obtidas ou restantes. Os dados individuais existem na coleção carregada. | Mostrar os membros com estados distinguíveis e acesso ao respectivo detalhe. Não exigir comparar manualmente contador e lista de letras. |
| 3 | Preservar a ordem dos marcos | A ordenação usa raridade e nome. No estado atual, a sequência de 14 dias aparece antes da de sete dias. | Definir ordem de progressão para famílias de marcos, preservando ordem alfabética onde fizer sentido, como letras. |
| 3 | Melhorar a leitura da arte no detalhe | Ícone da lista usa 32 px; no modal passa a 40 px para uma arte nativa de 16 px, com escala de 2,5. `pixelated` mantém bordas duras, mas distribui pixels de maneira desigual. | Usar escala inteira no destaque, por exemplo 48 ou 64 px, e conferir a distinção entre emblemas próximos no tamanho de uso. Aprovação da arte não precisa ser refeita. |
| 3 | Conferir a promessa de XP no perfil | O resumo do bot chama de “XP ganhos” a soma dos valores atuais do catálogo para conquistas obtidas; não consulta concessões históricas nem separa servidores. Alterar raridade muda esse total exibido mesmo sem nova concessão. | Rotular como valor da coleção ou obter um total histórico sustentado pelos dados; não apresentar a soma atual como recibo de XP. |

**Sequência recomendada:** corrigir Discord e foco; reorganizar coleção e
detalhes juntos; completar a leitura das coleções; ajustar ordenação e escala
das artes. A linha sobre XP é uma correção de significado da apresentação,
não uma proposta para redistribuir recompensas.

**Ainda sem observação suficiente:** aparência real dos banners em uma partida,
contraste medido, estados de evidência antiga/indisponível e renderização real
no Discord. Não foram classificados como defeitos visuais confirmados.

Inventário em 06/12/2026. Este documento organiza o trabalho restante; não
autoriza ativação, migração ou deploy. O estado de produção não foi consultado.

## Ponto de partida verificado

| Parte | Estado neste checkout |
| --- | --- |
| Catálogo | 112 conquistas em 17 famílias |
| Desenhos | 61: 26 letras, 10 dígitos, 7 tetraminós, 14 formas e 4 gestos |
| Arte | 112 aprovações registradas; todos os ícones do catálogo existem |
| Motor | 73 testes passaram, incluindo geometria, gestos, coleções, progresso e exemplos legais verdes/amarelos |
| Clientes | Coleção e detalhes na Activity; comando e apresentação no Discord implementados |
| Lançamento | `WORDLE_ACHIEVEMENTS_ENABLED` tem padrão `false`; valor efetivo em produção desconhecido |
| Textos | Catálogo tem nomes e descrições; revisão editorial final não comprovada |
| Pesquisa editorial | `docs/research/terminhos-conquistas/` não existe neste checkout |

Fontes: [catálogo](../packages/domain/src/games/wordle/achievements/catalog.ts),
[aprovação das artes](../apps/activity/achievement-art/review-status.json),
[Activity](../apps/activity/src/games/wordle/components/WordleAchievementsScreen.tsx),
[operação](wordle-operations.md) e [flag](wordle.md#achievement-feature-flag).

## Ordem de trabalho

### 1. Recuperar o material e fechar os textos

- [ ] Localizar a pesquisa das 112 conquistas e as propostas anteriores no histórico/checkout em que foram produzidas. Conferir os IDs com o catálogo atual antes de reutilizar.
- [ ] Revisar cada conquista individualmente: referência escolhida, nome, descrição e fidelidade à condição real. Registrar aprovação por ID; uma revisão de família não aprova automaticamente todos os itens.
- [ ] Usar lotes pequenos nesta ordem: vitórias; participação e streak; calendário/horários; precisão/feedback/estilo; variedade/vocabulário; desenhos; coleções.
- [ ] Corrigir a pontuação de `wordle_v2_pattern_staircase_inverted`: a descrição atual termina em `direita,.`.
- [ ] Aplicar somente os textos aprovados nos objetos em `packages/domain/src/games/wordle/achievements/content/`; atualizar o snapshot do contrato após revisar o diff.

**Pronto quando:** os 112 IDs tiverem decisão editorial explícita, inclusive
quando a decisão for manter o texto atual. A pesquisa é material de apoio;
não precisa virar texto visível no jogo.

### 2. Encerrar as decisões de catálogo

- [ ] Confirmar se `shapes_all` continua significando 10 formas entre as 14 disponíveis. Hoje nome/ID sugerem totalidade, mas descrição e regra exigem dez. Se esse alvo for mantido, alinhar o texto; se mudar a condição, avaliar o efeito sobre conquistas já obtidas.
- [ ] Registrar que os quatro gestos estão integrados e testados; uma coleção exclusiva de gestos não existe e só entra se for escolhida como ampliação.
- [ ] Conferir nomes, condições ocultas, raridades e XP com as regras atuais. Alterar balanceamento apenas se houver uma decisão concreta; não recriar IDs para uma revisão de texto.

**Pronto quando:** texto e condição de cada conquista descrevem o mesmo feito,
sem uma promessa ambígua de completar uma família inteira.

### 3. Validar a experiência completa

- [ ] Rodar as suítes atuais de API e contratos de achievements em banco isolado: desbloqueio, XP, repetição, legado e reconciliação.
- [ ] Rodar os testes da coleção da Activity, do comando e da renderização do bot.
- [ ] Inspecionar Activity em desktop e celular: bloqueada, obtida, secreta, progresso parcial, coleção completa, prévia e evidência de desenho, ícone e texto longo.
- [ ] Inspecionar no Discord o comando `/termo-conquistas`, seleção de conquista, imagem e evidência.
- [ ] Conferir banner, som, múltiplos desbloqueios na mesma jogada e retorno após desconexão; reconectar não pode duplicar aviso nem XP.
- [ ] Repetir com a flag desligada e ligada; verificar retomada do histórico salvo, mesma conquista em dois servidores e preservação da primeira evidência.
- [ ] Corrigir a documentação de manutenção que ainda descreve armazenamento por jogador/servidor e backfill antigo, confrontando-a com o serviço global e `wordle-operations.md`.

**Pronto quando:** testes relevantes passam e há registro da inspeção dos dois
clientes. Os testes de domínio já executados não substituem essa validação.

### 4. Preparar e executar a ativação

- [ ] Conferir o valor efetivo da flag no ambiente de destino e a versão do código implantada.
- [ ] Registrar o comportamento esperado na ativação: histórico elegível salvo enquanto a flag estava desligada pode conceder conquistas e XP; ativar não começa uma coleção do zero.
- [ ] Preparar a conferência de desbloqueios, XP e falhas de reconciliação, incluindo o comando manual documentado para um jogador de validação.
- [ ] Após autorização de lançamento, configurar `WORDLE_ACHIEVEMENTS_ENABLED=true`, reiniciar a API e conferir Activity e Discord com uma conta de validação.
- [ ] Conferir que novas tentativas/reconciliações não repetem recompensas. Em falha, desligar a flag para suspender concessões; isso não desfaz XP nem desbloqueios já persistidos.

**Pronto quando:** a coleção está acessível nos dois clientes, uma concessão
real foi conferida e as repetições preservam os dados sem nova recompensa.

## Escopo para concluir

A proposta é concluir catálogo, textos, apresentação, concessão e ativação.
Vitrine, títulos, molduras, álbum, metas, bingo, desafios e compartilhamento têm
trabalho próprio. Sua implementação ou liberação não deve ser tratada como
pré-requisito automático para concluir os achievements. As 112 artes já têm
aprovação registrada; refazê-las também não é uma etapa pendente por padrão.

Os planos de outubro e o plano comunitário são registros históricos. Suas
caixas marcadas ou abertas não substituem a conferência do código atual.

## Verificações desta organização

- Executado: `bun test packages/domain/src/games/wordle/achievements` — 73 passaram, zero falhas, sete snapshots.
- Conferido por leitura do catálogo e filesystem: 112 entradas, 61 desenhos, 112 aprovações e nenhum ícone ausente.
- Executado: `pnpm --filter @marquinhos/docs build` — contratos HTTP/Activity, referência de comandos, Starlight e links internos validados; build concluído com avisos de configuração/tamanho de chunks.
- Não executado nesta organização: integração com banco, inspeção visual dos clientes, consulta ou alteração de produção.
