import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { createServer } from 'vite';
import { report } from './report.mjs';
const server = await createServer({
  root: 'preview',
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 900 },
    locale: 'pt-BR',
    reducedMotion: 'reduce',
  });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(server.resolvedUrls.local[0] + 'compare.html');
  await page.waitForSelector('section', { timeout: 4000 });
  await page.addStyleTag({
    content:
      '.actual{color:#e8e6e1}.actual>dialog{position:absolute!important;inset:0;margin:0}.actual>:is(.mq-button,.mq-badge){width:100%} .actual{display:flex;align-items:start}.actual>:not(svg){flex:1}.actual>.mq-key,.actual>.mq-choice-row{flex:none} *{transition:none!important;animation:none!important}',
  });
  await page.mouse.move(1030, 880);
  const c = await page.context().newCDPSession(page);
  await c.send('DOM.enable');
  await c.send('CSS.enable');
  let { root } = await c.send('DOM.getDocument');
  for (let [states, forcedPseudoClasses] of [
    [
      ['Focus', 'Clear'],
      ['focus', 'focus-visible', 'focus-within'],
    ],
    [['Hover'], ['hover']],
    [['Pressed', 'Preview'], ['active']],
    [['Open'], ['open']],
  ]) {
    let { nodeIds } = await c.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: states
        .map(
          (s) =>
            'section[data-state="' +
            s +
            '"] .actual :is(.mq-button,.mq-menu,input,summary,li,select,.mq-field>div,.mq-segments label:nth-child(2),.mq-segments label:nth-child(2) input' +
            (s === 'Preview' ? ',.mq-key' : '') +
            '):not(.mq-segments label:not(:nth-child(2)) input)',
        )
        .join(','),
    });
    if (states.includes('Hover'))
      nodeIds.push(
        ...(
          await c.send('DOM.querySelectorAll', {
            nodeId: root.nodeId,
            selector: '[data-state=Hover] .mq-choice-row',
          })
        ).nodeIds,
      );
    for (let nodeId of nodeIds)
      await c.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses });
  }
  await page.evaluate(() => document.activeElement.blur());
  let rows = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.querySelectorAll('section')).map((s) => ({
      id: s.dataset.id,
      y: s.offsetTop,
      h: s.offsetHeight,
      w: s.querySelector('.ref').offsetWidth,
      actual: s
        .querySelector('.actual')
        .firstElementChild?.getBoundingClientRect().height,
    }));
  });
  if (
    rows.length !== (await page.evaluate(() => window.variantCount)) ||
    rows.some((r) => !r.actual)
  )
    throw Error('Há variantes ausentes ou sem dimensões.');

  let img = new PNG({ width: 1040, height: rows.at(-1).y + rows.at(-1).h });
  for (let y = 0; y < img.height; y += 4000) {
    let height = Math.min(img.height - y, 4000);
    await page.setViewportSize({ width: 1080, height: height });
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    let block = PNG.sync.read(
      Buffer.from(
        (
          await c.send('Page.captureScreenshot', {
            captureBeyondViewport: false,
            clip: { x: 0, y, width: 1040, height, scale: 1 },
          })
        ).data,
        'base64',
      ),
    );
    PNG.bitblt(block, img, 0, 0, 1040, height, 0, y);
  }
  const results = report(img, rows, browser.version());
  if (
    process.argv.includes('--strict') &&
    results.some((t) => t.differentPixels)
  )
    process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
}
