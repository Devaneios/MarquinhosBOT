import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const escapeHtml = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const encode = (png) =>
  'data:image/png;base64,' + PNG.sync.write(png).toString('base64');

export function report(sheet, rows, version) {
  const cards = [];
  const summary = [];
  for (const row of rows) {
    const width = row.w + 40;
    const pair = new PNG({ width: width * 2, height: row.h });
    const diff = new PNG({ width, height: row.h });
    for (const i of [0, 1])
      PNG.bitblt(sheet, pair, 4 + 520 * i, row.y, width, row.h, i * width, 0);
    let count = 0,
      peak = 0;
    for (let y = 0; y < row.h; y++)
      for (let x = 0; x < width; x++) {
        const p = 4 * (y * width * 2 + x),
          q = 4 * (y * width + x);
        let d = 0;
        for (let i = 0; i < 3; i++)
          d = Math.max(
            d,
            Math.abs(pair.data[p + i] - pair.data[p + i + 4 * width]),
          );
        if (d > 12) count++;
        peak = Math.max(peak, d);
        diff.data.set(d > 12 ? [255, 96, 96, 255] : [23, 24, 26, 255], q);
      }
    const family = row.id.split(' ')[0];
    summary.push({ variant: row.id, differentPixels: count, maxDelta: peak });
    cards.push(`<article data-family="${escapeHtml(family)}" data-diff="${count}"><h2>${escapeHtml(row.id)} <span>${count ? count + ' px' : 'OK'}</span></h2>
 <div class="pair"><img loading="lazy" width="${width * 2}" height="${row.h}" src="${encode(pair)}" alt="Penpot à esquerda, React à direita"></div>
 ${count ? `<details><summary>Mapa de diferenças</summary><img src="${encode(diff)}" alt="Pixels divergentes em vermelho"></details>` : ''}</article>`);
  }
  const matched = summary.filter((s) => !s.differentPixels).length;
  const html = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Marquinhos · Revisão visual</title>
<style>
body{background:#17181a;color:#e8e6e1;font:15px/1.5 system-ui;margin:auto;max-width:1100px;padding:20px}
h1{font-size:28px}h2{font:600 14px monospace;color:#a4a8b1}span{float:right;color:#5fbf77}b,article:not([data-diff="0"]) span{color:#ffb000}
nav{position:sticky;top:0;background:#17181a;padding:16px 0;border-block:2px solid #34363a;z-index:1}select,input{accent-color:#ffb000;font:inherit;color:inherit;background:#282b32;padding:6px;margin-right:12px}
article{padding:14px;border-bottom:1px solid #34363a}summary{cursor:pointer}img{display:block;margin:auto;image-rendering:pixelated}div,details{overflow:auto}p{max-width:85ch}
</style>
<b>M / UI &nbsp; + &nbsp; MARQUINHOS</b><h1>Revisão visual · ${rows.length} variantes</h1>
<p>${matched} sem diferenças acima da tolerância. ${rows.length - matched} com pixels destacados. Cada par mostra o espelho do Penpot reconstruído à esquerda e o React no Chrome à direita, em escala 1×.</p>
<p>Chrome ${escapeHtml(version)} · pt-BR · DPR 1. A contagem inclui pixels com diferença superior a 12 em qualquer canal RGB de 0 a 255. Estados simulados no navegador. A captura estática não inclui o cursor piscante, o menu nativo de opções nem o fundo modal.</p>
<nav><select aria-label="Família"><option value="">Todas as famílias</option>${[...new Set(rows.map((r) => r.id.split(' ')[0]))].map((n) => '<option>' + escapeHtml(n) + '</option>').join('')}</select><label><input type="checkbox">Só diferenças</label><span id="total"></span></nav>
${cards.join('')}
<script>
function filter(){let n=0;const name=document.querySelector('select').value;for(const card of document.querySelectorAll('article')){card.hidden=Boolean((name&&card.dataset.family!==name)||(document.querySelector('input').checked&&card.dataset.diff==='0'));if(!card.hidden)n++}document.getElementById('total').textContent=n+' variantes'}
document.addEventListener('change',filter);filter()
</script></html>`;
  mkdirSync('dist/visual', { recursive: true });
  writeFileSync('dist/visual/index.html', html);
  writeFileSync(
    'dist/visual/results.json',
    JSON.stringify(summary, null, 2) + '\n',
  );
  console.log(
    matched +
      ' / ' +
      rows.length +
      ' sem diferenças acima da tolerância. Relatório em dist/visual/index.html',
  );
  return summary;
}
