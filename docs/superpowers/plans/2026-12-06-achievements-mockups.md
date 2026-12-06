# Achievements — plano de mockups

> **For agentic workers:** Use superpowers:executing-plans para executar este
> recorte de prototipação. O código exploratório não é implementação de produto.

**Goal:** Permitir revisar as composições visuais do escopo validado.

**Architecture:** Protótipo independente no diretório de visualizações deste
chat, com artes existentes incorporadas e dados simulados. Navegação e filtros
locais, sem autenticação, backend ou persistência de produto.

**Tech Stack:** HTML/CSS/JavaScript; PNGs e fonte existentes, sem dependências novas.

**Spec:** [Acabamento dos achievements](../specs/2026-12-06-achievements-acabamento-design.md).

## Global Constraints

- Comandos e vitrine ficam em espera.
- Preservar a direção de colagem do anúncio e a grade organizada da Activity.
- Até dois banners no celular e três no desktop; detalhe pausa a fila.
- Emblema do detalhe em 64 px; seu desenho vem antes dos modelos.
- Mockups são descartáveis, usam dados de demonstração e não entram no produto.

## Review Focus

- Nomes longos e lotes grandes na colagem sem cortar texto ou esconder conquistas.
- Filtros combinados e resultado vazio no álbum.
- Conquista secreta bloqueada sem revelar nome ou arte.
- Detalhe preservando o contexto e retorno ao membro da coleção.
- Tela estreita com dois banners e estatísticas pós-vitória legíveis.

## Tarefa 1 — composições interativas

- [x] Criar visual independente com cenários de anúncio, álbum, detalhe,
  estatísticas e pós-vitória; controles de revisão ficam fora da interface.
- [x] Usar o catálogo e as artes existentes, com estado obtido/bloqueado simulado.
- [x] Acrescentar cenários de colagem com uma, algumas e muitas conquistas.
- [x] Permitir combinar filtros, selecionar conquista, consultar versões,
  navegar de uma coleção para um membro e voltar.
- [x] Conferir as composições no navegador e a ausência de erros de execução.
- [x] Entregar a revisão visual no chat; registrar ajustes solicitados antes
  de escrever o plano de implementação do produto.

Sem testes de produção para este protótipo. Verificação visual e das interações
locais responde à pergunta desta etapa. Atribuição de feitos à partida e envio
real ao Discord serão tratados no futuro plano de integração.

## Resultado da prototipação

O usuário apontou divergências visuais e funcionais do protótipo, em especial
no banner. Os cenários são ilustrativos e não constituem uma substituição da
interface existente. Sua aprovação visual não pode ser inferida da validação
prévia do escopo. O futuro plano deve partir dos componentes reais e modificar
somente o que a spec validada exige.

- Fragmento de revisão: `achievements-mockups.html`, no diretório de
  visualizações deste chat. Reúne nove cenários e alternância desktop/celular.
- Incorporados os 112 emblemas e a tipografia local do jogo. Desbloqueios e
  estatísticas são fictícios; o desenho de A usa uma fixture legal existente.
- Conferidos no navegador: colagens com 1/4/12 conquistas, filtros combinados,
  resultado vazio, detalhe com e sem evidência, versão/cor do modelo,
  ida/volta de membro, estatísticas e limites de dois/três banners.
- Sem erros de JavaScript observados. Na colagem de 12 em tela estreita, os
  12 itens permanecem presentes e os nomes não excedem suas caixas.
- Limite: mockup de apresentação; não valida concessão, temporizadores reais,
  reconciliação ou envio ao Discord. A simulação preserva os estados para
  revisão visual, sem reproduzir a infraestrutura do jogo.
- Ajuste feito na revisão: colagem no celular passou de uma coluna de cartões
  inclinados para uma distribuição em duas colunas com deslocamentos.
