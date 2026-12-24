import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { snapshot } from './read-penpot.mjs';
const [cmd, dir] = process.argv.slice(2);
if (!['check', 'pull'].includes(cmd)) throw Error('Use check ou pull');
const client = new Client({ name: 'marquinhos-ds', version: '1' });
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
async function remote(name) {
  if (dir)
    return read(
      join(dir, name ? 'components/' + name + '.json' : 'tokens.json'),
    );
  const response = await client
    .callTool({
      name: 'execute_code',
      arguments: {
        code:
          'return (' +
          snapshot.toString() +
          ')(penpot,' +
          JSON.stringify(name) +
          ')',
      },
    })
    .catch(() => {
      throw Error('Falha no MCP ao ler ' + (name || 'catálogo'));
    });
  if (response.isError)
    throw Error('Confira o arquivo DS e a conexão com o plugin Penpot');
  const data = JSON.parse(response.content[0].text);
  return typeof data === 'string' ? JSON.parse(data) : JSON.parse(data.result);
}
function reviewTarget(file) {
  if (file === 'penpot/tokens.json')
    return 'scripts/generate.mjs → src/penpot.css';
  const name = basename(file, '.json');
  const folder = name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  const owner = 'src/components/' + folder + '/' + name + '.tsx';
  return existsSync(owner)
    ? owner + ' → ' + name + ' + src/styles.css'
    : 'Verificar exportação em src/index.ts';
}
function compare(a, b, path, changes) {
  if (isDeepStrictEqual(a, b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      compare(a[k], b[k], path + '.' + k, changes);
  } else
    changes.push(
      (a === undefined ? '+ ' : b === undefined ? '- ' : '~ ') + path,
    );
}
try {
  if (!dir) {
    if (process.stdin.isTTY)
      throw Error(
        'Passe a URL MCP via stdin ou indique uma pasta de exportação.',
      );
    const input = readFileSync(0, 'utf8').trim();
    if (!URL.canParse(input)) throw Error('URL MCP inválida');
    const url = new URL(input);
    if (
      url.protocol !== 'https:' &&
      !['127.0.0.1', 'localhost'].includes(url.hostname)
    )
      throw Error('Use HTTPS');
    try {
      await client.connect(new StreamableHTTPClientTransport(url));
    } catch {
      throw Error('Falha ao conectar ao MCP do Penpot');
    }
  }
  const meta = await remote('');
  if (
    meta.schema !== 1 ||
    meta.file !== '73d85e7a-6fd2-81cb-8009-24b282e4d037' ||
    !meta.families.length ||
    !Object.keys(meta.tokens).length
  )
    throw Error('Espelho inválido');
  const files = new Map([['penpot/tokens.json', meta]]);
  for (const n of meta.families) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(n))
      throw Error('Nome de família inválido');
    const data = await remote(n);
    if (!Array.isArray(data.properties) || !Object.keys(data.variants).length)
      throw Error('Família incompleta: ' + n);
    files.set('penpot/components/' + n + '.json', data);
  }
  if (!dir && !isDeepStrictEqual(meta, await remote('')))
    throw Error('O catálogo mudou durante a leitura. Repita a operação.');
  const local = new Set([
    'penpot/tokens.json',
    ...readdirSync('penpot/components')
      .filter((n) => n.endsWith('.json'))
      .map((n) => 'penpot/components/' + n),
  ]);
  for (const file of new Set([...local, ...files.keys()])) {
    const next = files.get(file),
      changes = [];
    compare(local.has(file) ? read(file) : undefined, next, file, changes);
    if (!changes.length) continue;
    console.log('Revisar', reviewTarget(file));
    console.log(file, changes.length, changes.slice(0, 8).join('\n'));
    if (cmd === 'check') {
      process.exitCode = 1;
      continue;
    }
    if (next) writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
    else unlinkSync(file);
  }
  console.log(
    meta.families.length,
    'famílias,',
    Object.keys(meta.tokens).length,
    'tokens',
  );
} finally {
  await client.close();
}
