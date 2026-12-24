import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';

const catalog = new URL('../penpot/components/', import.meta.url);
const output = new URL('../dist/storybook-variants/', import.meta.url);

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of readdirSync(catalog)
  .filter((name) => name.endsWith('.json'))
  .sort()) {
  const name = file.slice(0, -5);
  const { properties, variants } = JSON.parse(
    readFileSync(new URL(file, catalog), 'utf8'),
  );
  const exports = Object.keys(variants).map((key) => {
    const values = JSON.parse(key);
    const label = properties
      .map((property) => property + ' = ' + values[property])
      .join(' · ');
    const id = properties
      .map((property) => property + '_' + values[property])
      .join('_')
      .replace(/[^a-zA-Z0-9_]/g, '_');
    return `export const Variant_${id} = { name: ${JSON.stringify(label)}, args: { variant: ${JSON.stringify(key)} } };`;
  });

  const source = `// Generated from the Penpot mirror.
import { PenpotStory } from '../../.storybook/penpot-story.jsx';
import catalog from '../../penpot/components/${file}';

export default {
  title: 'Componentes/${name}/Penpot',
  parameters: { controls: { disable: true } },
  render: ({ variant }) => <PenpotStory name="${name}" variant={variant} layer={catalog.variants[variant]} />,
};

${exports.join('\n')}
`;
  writeFileSync(new URL(name + '.stories.jsx', output), source);
}
console.log('Variantes do Storybook geradas em ' + fileURLToPath(output));
