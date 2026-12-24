import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) =>
  JSON.parse(readFileSync('penpot/' + name + '.json', 'utf8'));
const { tokens, families } = read('tokens');
const variable = (n) => '--mq-' + n.replaceAll('.', '-');
const ref = (n) => 'var(' + variable(n) + ')';
const value = (v) =>
  String(v).replace(/\{([^}]+)\}/g, (_, k) => {
    if (!tokens[k]) throw Error('Token ausente: ' + k);
    return ref(k);
  });
const css = [
  '/* Gerado do Penpot. Edite a origem e rode pnpm generate. */',
  ':root {',
];
for (const [n, t] of Object.entries(tokens)) {
  let v = t.value;
  if (t.type === 'typography' && v.letterSpacing)
    css.push('  ' + variable(n) + '-tracking: ' + value(v.letterSpacing) + ';');
  if (t.type === 'typography')
    v = [v.fontWeight, v.fontSize + '/' + v.lineHeight, v.fontFamily].join(' ');
  if (t.type === 'fontFamilies') v = v.map((x) => JSON.stringify(x)).join(',');
  css.push('  ' + variable(n) + ': ' + value(v) + ';');
}
css.push('}');
const data = {},
  icons = {},
  banner = {};
let dismiss;
const fill = (t) =>
  t.tokens?.fill ? ref(t.tokens.fill) : t.fills?.[0]?.fillColor;
function backgrounds(layers, w, h) {
  return layers
    .filter((t) => !t.hidden && fill(t))
    .reverse()
    .map((t) => {
      const [x, y, width, height] = t.box,
        c =
          t.opacity != null
            ? 'color-mix(in srgb,' +
              fill(t) +
              ' ' +
              t.opacity * 100 +
              '%,transparent)'
            : fill(t);
      return (
        'linear-gradient(' +
        c +
        ' 0 0) ' +
        x +
        'px ' +
        y +
        'px / calc(100% - ' +
        (w - width) +
        'px) calc(100% - ' +
        (h - height) +
        'px) no-repeat'
      );
    })
    .join(',\n  ');
}
for (const name of families) {
  const { properties, variants } = read('components/' + name);
  const rows = Object.entries(variants).map(([key, t]) => [JSON.parse(key), t]);
  data[name] = Object.fromEntries(
    properties.map((p) => [p, [...new Set(rows.map(([v]) => v[p]))].sort()]),
  );
  for (const [v, t] of rows) {
    const [, , w, h] = t.box;
    if (name === 'Icon')
      icons[v.Name] = t.children
        .map(
          ({ box: [x, y, a, b] }) =>
            'M' + x + ' ' + y + 'h' + a + 'v' + b + 'h-' + a + 'Z',
        )
        .join('');
    if (name === 'Banner' && v.Action === 'No') {
      const socket = t.children.find((s) => s.name === 'Leading');
      dismiss = t.children
        .find((s) => s.name === 'Dismiss')
        .children.find((s) => s.name === 'Close').path;
      const byName = (n) => socket.children.find((s) => s.name === n);
      const stops = byName('Glow').fills[0].fillColorGradient.stops;
      css.push(
        '.mq-banner[data-tone="' +
          v.Tone +
          '"]{--socket:' +
          fill(byName('Socket')) +
          ';--inset:' +
          fill(byName('Inset')) +
          ';--lower:' +
          fill(byName('Lower edge')) +
          ';--glow:radial-gradient(' +
          stops.map((r) => r.color + ' ' + r.offset * 100 + '%').join(',') +
          ');}',
      );
    }
    if (name === 'Banner')
      banner[v.Tone + v.Action] = t.children
        .flatMap((s) => (s.name === 'Idle sparks' ? s.children : [s]))
        .filter((s) => s.path)
        .map((s) => ({
          path: s.path,
          box: s.box,
          color: fill(s),
          gradient: s.fills[0].fillColorGradient,
          opacity: (s.opacity ?? 1) * (s.fills[0].fillOpacity ?? 1),
        }));
    if (
      name === 'Button' &&
      (['Primary', 'Secondary', 'Danger'].includes(v.Tone) ||
        (v.Tone === 'Quiet' && ['Hover', 'Pressed'].includes(v.State))) &&
      ['Rest', 'Hover', 'Pressed', 'Disabled'].includes(v.State)
    ) {
      const skin = t.children.find((r) => r.name === 'Keycap');
      const label = t.children.find((r) => r.name === 'Label');
      const state = {
        Rest: '',
        Hover: ':hover:not(:disabled)',
        Pressed: ':active:not(:disabled)',
        Disabled: ':disabled',
      }[v.State];
      css.push(
        '.mq-button[data-tone="' +
          v.Tone +
          '"][data-size="' +
          v.Size +
          '"]' +
          state +
          ' { color:' +
          fill(label) +
          '; background:' +
          backgrounds(skin.children, w, h) +
          '; }',
      );
    }
    if (
      ['Radio', 'Switch', 'Checkbox'].includes(name) &&
      ['Rest', 'Hover'].includes(v.State)
    ) {
      css.push(
        (v.State === 'Hover' ? '.mq-choice-row:hover ' : '') +
          '.mq-choice[data-kind="' +
          name +
          '"][data-value="' +
          v.Value +
          '"]' +
          ' {width:' +
          w +
          'px;height:' +
          h +
          'px;background:' +
          backgrounds(t.children, w, h) +
          ';}',
      );
    }
    if (name === 'Avatar' && v.Source === 'Sprite' && v.Presence === 'Unknown')
      css.push(
        '.mq-avatar-sprite {background:' + backgrounds(t.children, w, h) + ';}',
      );
    if (name === 'Panel') {
      const base = backgrounds(t.children.slice(0, 4), w, h);

      const details = t.children.slice(4).map((r) => {
        const [x, y, width, height] = r.box;
        const c = fill(r);
        return (
          'linear-gradient(' +
          c +
          ' 0 0) ' +
          (r.name === 'Base' ? 'left ' : '') +
          x +
          'px ' +
          (r.name === 'Base' ? 'bottom 2px' : y + 'px') +
          ' / calc(100% - ' +
          (w - width) +
          'px) ' +
          height +
          'px no-repeat'
        );
      });
      if (v.Depth === 'Flat')
        css.push(
          ':root{--mq-panel-selected:' +
            details[0] +
            ',' +
            base.replaceAll(
              fill(t.children[0]),
              'var(--mq-color-action-primary)',
            ) +
            ';}',
        );
      css.push(
        ':root{--mq-panel-' +
          v.Depth +
          ':' +
          [...details, base].join(',') +
          ';}',
      );
    }
    if (name === 'Avatar' && v.Source === 'Initials') {
      if (v.Presence === 'Unknown')
        css.push(
          ':root{--mq-avatar-frame:' +
            backgrounds(
              t.children.filter((t) => t.type === 'rectangle'),
              w,
              h,
            ) +
            ';}',
        );
      const status = t.children.filter((r) =>
        ['Status plate', 'Presence'].includes(r.name),
      );
      if (status.length)
        css.push(
          '.mq-avatar[data-presence="' +
            v.Presence +
            '"]::after{background:' +
            backgrounds(status, w, h) +
            ';}',
        );
    }
    if (name === 'Keycap' && v.State === 'Rest') {
      const grad = (i) =>
        'linear-gradient(' +
        t.children[i].fills[0].fillColorGradient.stops
          .map((s) => s.color)
          .join(',') +
        ')';
      css.push(
        '.mq-key[data-kind="' +
          v.Kind +
          '"] {--base:' +
          grad(0) +
          ';--cap:' +
          grad(1) +
          ';--surface:' +
          grad(2) +
          ';color:' +
          fill(t.children[3]) +
          ';width:calc(var(--unit) * ' +
          w / 40 +
          ');}',
      );
    }
  }
}
const outputs = {
  'src/penpot.css': css.join('\n') + '\n',
  'src/penpot.ts':
    '// Gerado por scripts/generate.mjs\n' +
    Object.entries({ variants: data, icons, banner, dismiss })
      .map(
        ([key, val]) =>
          'export const ' + key + ' = ' + JSON.stringify(val) + ' as const;',
      )
      .join('\n') +
    '\n',
};
for (const [file, text] of Object.entries(outputs)) {
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== text)
      throw Error('Execute pnpm generate: ' + file);
  } else writeFileSync(file, text);
}
