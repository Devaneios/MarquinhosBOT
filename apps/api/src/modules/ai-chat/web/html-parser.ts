import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

export const MAX_LINKS = 150;
const MAX_LABEL_CHARS = 80;
const MAX_TITLE_CHARS = 200;
const NOISE_SELECTOR =
  'script, style, noscript, template, head, iframe, svg, form, nav, header, footer, aside';

const createTurndownService = () =>
  new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    linkStyle: 'inlined',
    emDelimiter: '_',
  }).use(gfm);

const turndownService = createTurndownService();

interface CodeElement {
  textContent: string | null;
  getAttribute(name: string): string | null;
}

function isCodeElement(value: unknown): value is CodeElement {
  return (
    typeof value === 'object' &&
    value !== null &&
    'getAttribute' in value &&
    typeof value.getAttribute === 'function' &&
    'textContent' in value
  );
}

// Preserve language-xxx/lang-xxx class hints in fenced code blocks.
turndownService.addRule('fencedCodeLanguage', {
  filter: (node) =>
    node.nodeName === 'PRE' && node.firstChild?.nodeName === 'CODE',
  replacement: (_content, node) => {
    const firstChild: unknown = node.firstChild;
    const codeEl = isCodeElement(firstChild) ? firstChild : null;
    const className = codeEl?.getAttribute('class') ?? '';
    const lang = /(?:language|lang)-(\S+)/.exec(className)?.[1] ?? '';
    return `\n\n\`\`\`${lang}\n${codeEl?.textContent}\n\`\`\`\n\n`;
  },
});

/** Converts an HTML document into the content fields requested by the fetcher. */
export function parseHtmlPage(
  html: string,
  base: URL,
  mode: 'text' | 'links',
): { title: string; content: string; links: string[] } {
  const $ = cheerio.load(html);
  const title = extractTitle($);
  const content = mode === 'text' ? htmlToMarkdown($, base) : '';
  const links = mode === 'links' ? extractLinks($, base) : [];
  return { title, content, links };
}

function htmlToMarkdown($: ReturnType<typeof cheerio.load>, base: URL): string {
  const document = cheerio.load($.html());
  document(NOISE_SELECTOR).remove();
  document('img').remove();
  document('a[href]').each((_, el) => {
    const href = document(el).attr('href');
    if (!href) return;
    try {
      document(el).attr('href', new URL(href, base).toString());
    } catch {
      document(el).removeAttr('href');
    }
  });
  const bodyHtml = document('body').html() ?? document.html();
  return turndownService.turndown(bodyHtml).trim();
}

function extractTitle($: ReturnType<typeof cheerio.load>): string {
  const candidates = [
    $('head > title').first().text(),
    $('meta[property="og:title"]').attr('content') ?? '',
    $('h1').first().text(),
  ];
  const title = candidates.find((value) => value.trim().length > 0) ?? '';
  return title.trim().replace(/\s+/g, ' ').slice(0, MAX_TITLE_CHARS);
}

function extractLinks($: ReturnType<typeof cheerio.load>, base: URL): string[] {
  const found = new Map<string, string>();
  const self = new URL(base.toString());
  self.hash = '';
  const selfKey = self.toString();

  $('a[href]').each((_, el) => {
    if (found.size >= MAX_LINKS) return false;
    const href = $(el).attr('href');
    if (!href) return;
    let target: URL;
    try {
      target = new URL(href, base);
    } catch {
      return;
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return;
    if (target.hostname !== base.hostname) return;

    target.hash = '';
    const key = target.toString();
    if (key === selfKey || found.has(key)) return;

    found.set(
      key,
      $(el).text().trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL_CHARS),
    );
  });

  return [...found].map(([url, label]) => (label ? `${label} → ${url}` : url));
}
