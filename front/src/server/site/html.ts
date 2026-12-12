/* Текст новости: очистка HTML и перевод между HTML и простым текстом ✳ (30.11.2026, SITE.md «Новости»).

   Новость хранится готовым HTML, и страница новости показывает его как есть, поэтому в базу он попадает
   только через `sanitizeHtml`: разрешённые теги без чужих атрибутов, текст с экранированными `<` и `>`.
   Чистится по белому списку, а не вырезанием опасного: перенесённые со старого сайта тексты набирались в
   Word и в редакторе старой админки — в них `<o:p>`, `style`, условные комментарии MS Office, и чёрный
   список рано или поздно что-то пропустил бы. Библиотеку очистки не взяли: DOMPurify на сервере требует
   jsdom (его у приложения нет в рабочих зависимостях), а нужный список тегов короткий.

   ✳ 12.12.2026 Новость правят редактором с форматированием (`features/rich-text`, TipTap): он присылает HTML
   (`body_html`), и тот проходит ту же очистку; набор узлов редактора — этот же белый список, поэтому перенесённые
   тексты правятся без потерь. Простой текст (`body`, абзацы — пустой строкой) ручка по-прежнему понимает: `textToHtml`
   превращает его в абзацы. */

import { parseYoutubeId, youtubeEmbedUrl } from '../../shared/lib/siteMedia';
import { isTextColor } from '../../shared/lib/textColors';

/** Теги, которые остаются; остальные снимаются, их текст остаётся. */
const ALLOWED = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote',
  'a', 'img', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr',
]);
/** Теги без закрывающего. */
const VOID = new Set(['br', 'img', 'hr']);
/** Теги, которые уходят вместе с содержимым. */
const DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'xml', 'head', 'title'];
/** Заголовки старого сайта крупнее нашей шкалы — `h1` становится `h2`, `h5`/`h6` — `h4`. */
const RENAME: Record<string, string> = { h1: 'h2', h5: 'h4', h6: 'h4' };

export type SanitizeOptions = {
  /** Откуда пришёл текст: относительные адреса картинок и ссылок старого сайта (`/images/x.jpg`)
   *  становятся абсолютными от него (`https://ttfrk.kz/images/x.jpg`). Без него такие адреса снимаются. */
  origin?: string;
};

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Текст между тегами: `<` и `>` экранируются, `&` — если это не готовая сущность. */
const escapeText = (v: string) => v.replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…',
  bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', middot: '·', bull: '•', deg: '°', copy: '©', reg: '®',
  trade: '™', times: '×', minus: '−', shy: '',
};

/** Сущности HTML → знаки (числовые и самые частые именованные). */
export function decodeEntities(v: string): string {
  return v.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Атрибуты тега: имя → значение (без кавычек, сущности раскрыты). */
function attributes(raw: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out.set(m[1].toLowerCase(), decodeEntities(m[2] ?? m[3] ?? m[4] ?? '').trim());
  return out;
}

/** Адрес ссылки или картинки: только http(s) (и почта у ссылок); относительный — от `origin`. */
function safeUrl(v: string, kind: 'href' | 'src', origin?: string): string | null {
  const url = v.replace(/[\u0000-\u001f\u007f\s]+/g, '');
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (kind === 'href' && /^mailto:/i.test(url)) return url;
  if (url.startsWith('/media/')) return url;
  if (url.startsWith('//')) return 'https:' + url;
  if (url.startsWith('/') && origin) return origin.replace(/\/+$/, '') + url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('#')) return null;
  if (origin && !url.startsWith('.')) return origin.replace(/\/+$/, '') + '/' + url;
  return null;
}

function openTag(name: string, raw: string, opts: SanitizeOptions): string | null {
  const a = attributes(raw);
  if (name === 'a') {
    const href = a.get('href');
    const url = href ? safeUrl(href, 'href', opts.origin) : null;
    return url ? `<a href="${escapeAttr(url)}" rel="noopener noreferrer nofollow">` : '<a>';
  }
  if (name === 'img') {
    const src = a.get('src');
    const url = src ? safeUrl(src, 'src', opts.origin) : null;
    if (!url) return null;
    const alt = a.get('alt') ?? '';
    return `<img src="${escapeAttr(url)}" alt="${escapeAttr(alt)}" loading="lazy">`;
  }
  if (name === 'td' || name === 'th') {
    const span = (k: string) => (/^\d{1,2}$/.test(a.get(k) ?? '') ? ` ${k}="${a.get(k)}"` : '');
    return `<${name}${span('colspan')}${span('rowspan')}>`;
  }
  return `<${name}>`;
}

/* Ролик YouTube ✳ (12.12.2026) — единственный `iframe`, который остаётся, и только в нашем виде: из чужого тега берётся
   один id ролика, тег пишем сами. До снятия опасных тегов ролик прячется меткой с нулевым знаком: в тексте её быть не
   может — нулевые знаки из входа вычищены. */
const MARK = String.fromCharCode(0);
const IFRAME = /<iframe\b((?:[^>"']|"[^"]*"|'[^']*')*)>[\s\S]*?(?:<\/iframe\s*>|$)/gi;
const hideVideos = (html: string) =>
  html.split(MARK).join('').replace(IFRAME, (_m, raw: string) => {
    const id = parseYoutubeId(attributes(raw).get('src') ?? '');
    return id ? `${MARK}${id}${MARK}` : '';
  });
const showVideos = (html: string) =>
  html.replace(new RegExp(`${MARK}([A-Za-z0-9_-]{11})${MARK}`, 'g'), (_m, id: string) =>
    `<iframe src="${youtubeEmbedUrl(id)}" title="Видео" loading="lazy" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`);

/** Очистить HTML по белому списку. Результат можно вставлять в страницу как есть. */
export function sanitizeHtml(html: string, opts: SanitizeOptions = {}): string {
  let s = hideVideos(html.replace(/\r\n?/g, '\n'));
  // Комментарии (и условные комментарии MS Office) и CDATA.
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<![^>]*>/g, '').replace(/<\?[\s\S]*?\?>/g, '');
  for (const tag of DROP_WITH_CONTENT) s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?(?:<\\/${tag}\\s*>|$)`, 'gi'), '');
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  // Цвет текста ✳ (12.12.2026): `span` остаётся только с именем цвета из набора; закрывающий — лишь у оставшегося.
  const spans: boolean[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    out.push(escapeText(s.slice(last, m.index)));
    last = re.lastIndex;
    const closing = m[1] === '/';
    const raw = m[2].toLowerCase();
    const name = RENAME[raw] ?? raw;
    if (name === 'span') {
      const color = closing ? null : attributes(m[3]).get('data-color');
      if (closing) {
        if (spans.pop()) out.push('</span>');
      } else {
        spans.push(isTextColor(color));
        if (isTextColor(color)) out.push(`<span data-color="${color}">`);
      }
      continue;
    }
    if (!ALLOWED.has(name)) continue;
    if (closing) {
      if (!VOID.has(name)) out.push(`</${name}>`);
      continue;
    }
    const tag = openTag(name, m[3], opts);
    if (tag) out.push(tag);
  }
  out.push(escapeText(s.slice(last)));
  // Незакрытый цвет не должен перекрасить остаток страницы.
  for (const kept of spans) if (kept) out.push('</span>');
  return showVideos(out.join('').replace(/(<p>\s*(&nbsp;|\s)*<\/p>\s*)+/g, '')).trim();
}

/** Простой текст → абзацы: пустая строка делит абзацы, перевод строки внутри — `<br>`. */
export function textToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeText(p.replace(/&/g, '&amp;')).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/** HTML → простой текст: абзацы и строки таблиц — через пустую строку, `<br>` — переводом строки. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/\r\n?/g, '\n')
      .replace(/\s*\n\s*/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|blockquote|li|tr|table|ul|ol)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Начало текста одной строкой — для карточки в ленте: не длиннее `max`, по границе слова. */
export function excerpt(html: string, max = 220): string {
  const text = htmlToText(html).replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:—–-]+$/, '') + '…';
}
