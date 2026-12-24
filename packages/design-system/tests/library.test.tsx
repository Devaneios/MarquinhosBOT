import * as UI from '@marquinhos/design-system';
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderToStaticMarkup as render } from 'react-dom/server';
import catalog from '../penpot/tokens.json';

test('all Penpot families have a React export and generated axes', () => {
  expect(
    Object.keys(UI)
      .filter((k) => k !== 'variants')
      .sort(),
  ).toEqual(catalog.families);
  expect(Object.keys(UI.variants).sort()).toEqual(catalog.families);
  for (const name of catalog.families) {
    const { properties, variants } = JSON.parse(
      readFileSync('penpot/components/' + name + '.json', 'utf8'),
    );
    for (const [key, layer] of Object.entries(variants)) {
      expect(Object.keys(JSON.parse(key))).toEqual(properties);
      expect(layer).toHaveProperty('name', name);
    }
  }
});
test('every token has a scoped CSS variable and all icon paths render', () => {
  const css = readFileSync('src/penpot.css', 'utf8');
  for (const key of Object.keys(catalog.tokens))
    expect(css).toContain('--mq-' + key.replaceAll('.', '-') + ':');
  expect(css).not.toMatch(/undefined|NaN/);
  for (const name of UI.variants.Icon.Name)
    expect(render(<UI.Icon name={name} />)).toContain('<path d="M');
});
test('toggle, pending, disabled, mixed and native form controls', () => {
  expect(render(<UI.Button pressed>Fixar</UI.Button>)).toContain(
    'aria-pressed="true"',
  );
  expect(render(<UI.Button pending>Salvar</UI.Button>)).toContain(
    'disabled=""',
  );
  expect(
    render(<UI.Field label="Prazo" type="date" error="Data inválida" />),
  ).toContain('aria-invalid="true"');
  expect(render(<UI.Switch label="Sons" defaultChecked />)).toContain(
    'role="switch"',
  );
  expect(render(<UI.Checkbox mixed label="Todos" />)).toContain(
    'data-value="Mixed"',
  );
  expect(
    render(
      <UI.Keycap kind="Wide" preview="x">
        ⏎
      </UI.Keycap>,
    ),
  ).not.toContain('data-preview');
});
test('progress clamps bounds and distinguishes an unknown duration', () => {
  expect(
    render(<UI.Progress label="Tempo" value={67} mode="countdown" />),
  ).toContain('01:07');
  expect(render(<UI.Progress label="Meta" value={120} />)).toContain(
    'aria-valuenow="100"',
  );
  expect(render(<UI.Progress label="Meta" />)).not.toContain('aria-valuenow');
});
test('check detects structural and token changes without writing to the mirror', () => {
  const dir = mkdtempSync(join(tmpdir(), 'penpot-ds-'));
  const run = () =>
    spawnSync(process.execPath, ['scripts/penpot.mjs', 'check', dir], {
      encoding: 'utf8',
    });
  try {
    cpSync('penpot', dir, { recursive: true });
    expect(run().status).toBe(0);
    const file = join(dir, 'components/Button.json'),
      data = JSON.parse(readFileSync(file, 'utf8'));
    data.variants[Object.keys(data.variants)[0]].children[0].box[0] += 2;
    writeFileSync(file, JSON.stringify(data));
    writeFileSync(
      join(dir, 'tokens.json'),
      JSON.stringify({
        ...catalog,
        tokens: { ...catalog.tokens, 'space.4': { value: '5px' } },
      }),
    );
    const diff = run();
    expect(diff.status).toBe(1);
    expect(diff.stdout).toContain('children.0.box.0');
    expect(diff.stdout).toContain('src/components/button/Button.tsx → Button');
    expect(diff.stdout).toContain('space.4');
    expect(readFileSync(file, 'utf8')).not.toEqual(
      readFileSync('penpot/components/Button.json', 'utf8'),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
