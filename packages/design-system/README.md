# @marquinhos/design-system

Biblioteca interna para React 19. A fonte visual é o arquivo **DS** do Penpot. Este pacote exporta TypeScript e CSS para um bundler como Vite. A galeria roda separada da Activity.

```sh
pnpm --filter @marquinhos/design-system preview
```

```tsx
import { Button, Disclosure, Icon } from '@marquinhos/design-system';
import '@marquinhos/design-system/styles.css';

export function Exemplo() {
  return (
    <Disclosure label="Detalhes">
      <Button leading="Plus">Adicionar</Button>
      <Button tone="Quiet" aria-label="Fechar">
        <Icon name="Close" />
      </Button>
    </Disclosure>
  );
}
```

## Storybook

O catálogo publicado pelo GitHub Pages fica em [MarquinhosBOT / Storybook](https://devaneios.github.io/MarquinhosBOT/storybook/).

```sh
pnpm --filter @marquinhos/design-system storybook
```

Abra o catálogo em http://localhost:6006 e selecione um componente na barra lateral. O build estático fica em `dist/storybook` após executar `pnpm --filter @marquinhos/design-system build:storybook`.

Em **Componentes → [nome] → Penpot**, cada combinação do espelho tem uma story própria, identificada pelos nomes e valores dos eixos do Penpot. Os exemplos de uso também aparecem na seção de cada componente. O catálogo de variantes é gerado a partir de `penpot/components` ao iniciar o Storybook ou ao fazer o build. Reinicie o Storybook depois de atualizar o espelho.

As stories usam o mesmo exemplo React da comparação visual. Para facilitar a inspeção, hover, foco e pressão recebem o estilo correspondente mesmo com o ponteiro fora do exemplo. Na variante Open de Select, clique no campo para exibir a lista nativa.

## Usar na Activity

Na etapa de integração, adicione `@marquinhos/design-system` como dependência `workspace:*` de `marquinhos-activity-client` e importe `@marquinhos/design-system/styles.css` uma vez no ponto de entrada. A galeria e a validação visual usam os mesmos imports públicos do exemplo.

| Controles                                                                      | Superfícies                                                          | Feedback                             |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------ |
| Button, Checkbox, Field, Icon, Keycap, Radio, SegmentedControl, Select, Switch | Avatar, Card, Dialog, Disclosure, ListItem, MenuItem, Panel, Toolbar | Alert, Badge, Banner, Progress, Stat |

## Verificar mudanças no Penpot

Em `packages/design-system`, abra o arquivo DS com o plugin MCP conectado. O cliente usa Streamable HTTP e recebe a URL completa pela entrada padrão. Guarde a URL autenticada fora do Git. No zsh ou bash, a leitura abaixo oculta o valor e evita gravá-lo no histórico.

```sh
read -rs endpoint
printf '%s' "$endpoint" | node scripts/penpot.mjs check
```

O comando é somente leitura. Retorna 0 para igualdade e 1 para diferenças. Uma falha de conexão ou validação também encerra a execução com erro e mensagem. Para cada arquivo alterado, o relatório aponta a implementação correspondente, conta as diferenças e mostra até oito caminhos. Os sinais `+`, `-` e `~` indicam adição, remoção e alteração. Exemplo de alteração simulada em Button:

```text
Revisar src/components/button/Button.tsx → Button + src/styles.css
~ penpot/components/Button.json.variants.{"Tone":"Danger","Size":"M","State":"Disabled"}.children.0.box.0
```

Para aceitar a nova referência, revise o relatório antes de atualizar. O pull substitui os JSON locais, inclusive removendo arquivos de famílias que saíram da biblioteca. Ele não escreve no Penpot. Confira o diff e adapte os componentes manuais.

```sh
printf '%s' "$endpoint" | node scripts/penpot.mjs pull
unset endpoint
pnpm generate
pnpm typecheck
pnpm lint
pnpm test
pnpm build:preview
```

Para comparar com outra cópia do espelho sem rede, use `pnpm penpot:check /caminho/para/penpot`. O mesmo formato é aceito em `pnpm penpot:pull /caminho/para/penpot`.

## Contrato do espelho

- [penpot/tokens.json](penpot/tokens.json) identifica o arquivo, a versão do formato, os temas, o catálogo e os tokens com conjunto, tipo, valor original e aliases.
- Cada arquivo em [penpot/components](penpot/components) contém os eixos em `properties` e as combinações reais em `variants`. A chave é o JSON das propriedades da variante. A árvore preserva a ordem das camadas, referências de instâncias, textos, vínculos de tokens, cores, caminhos, bordas, sombras e atributos de layout. `box` contém x e y em relação ao pai, largura e altura em px, com precisão de milésimos. A origem do componente é zero.
- [scripts/read-penpot.mjs](scripts/read-penpot.mjs) lê os mestres. IDs de camadas, posição da prancha, notas externas e fluxos de protótipo ficam fora da comparação. O formato cobre a biblioteca atual e não serve como backup integral do arquivo.
- [scripts/generate.mjs](scripts/generate.mjs) produz [src/penpot.css](src/penpot.css) e [src/penpot.ts](src/penpot.ts). Gera variáveis `--mq-*`, eixos de variantes, ícones, molduras de Banner e camadas de Button, Avatar, Keycap, Checkbox, Switch e Radio. O JSON completo não entra no bundle da galeria.
- [src/components](src/components) contém uma pasta por componente público com implementação e stories. As implementações privadas de Choice e InputFrame atendem controles que compartilham comportamento ou estrutura. A folha pública mantém a ordem da cascata.
- Os estados de foco, pressão e hover usam a interação do navegador. Field e Select usam controles nativos. Keycap preserva o acabamento arredondado do teclado. As fontes são empacotadas localmente.

A comparação detecta mudanças do design em relação à referência aceita. Os testes offline verificam a geração, o catálogo de exports, os eixos e comportamentos selecionados. Alterações de composição, acessibilidade e CSS manual exigem revisão na galeria. A igualdade dos JSON não garante equivalência visual de cada estado no navegador.

## Comparação visual

Com o Chrome instalado, execute `pnpm --filter @marquinhos/design-system test:visual`. Abra `dist/visual/index.html` no diretório do pacote para comparar cada par e ver os pixels divergentes. As medições ficam em `dist/visual/results.json`. Acrescente `--strict` para retornar erro se houver qualquer pixel acima da tolerância.

A referência é reconstruída no navegador a partir das camadas do espelho local. Para conferir se o espelho está atualizado, execute `penpot:check` antes. O teste renderiza o React a 1×, força pseudoestados pelo Chrome e exibe diálogos sem bloquear os demais exemplos. Conta divergência quando a diferença absoluta supera 12 em algum canal RGB. Fontes, transformações fracionárias e controles nativos podem variar por plataforma. A comparação não cobre o comportamento modal nem substitui testes de interação.
