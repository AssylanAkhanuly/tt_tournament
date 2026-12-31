/* Перевод сайта ✳ (31.12.2026, замечание федерации: «каз и англ язык»; SITE.md «Языки»). Ключ — сама русская строка: сайт рисуется
   по-русски на сервере, а словарь (`locales/{kk,en}/site.json`) подставляет перевод в браузере. Нет строки в словаре — остаётся
   русская: названия турниров, документов, имена и тексты федерации показываются как введены.
   Числа и даты — образцами: «15–17 декабря 2026», «Через 26 д 17 ч», «стол 3». Переводы наши, подлежат проверке федерацией. */

import type { Lang } from './config';
import en from './locales/en/site.json';
import kk from './locales/kk/site.json';

const WORDS: Record<Exclude<Lang, 'ru'>, Record<string, string>> = { kk, en };

const RU_OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const FULL = {
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const SHORT = {
  kk: ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
/** Номер месяца по русскому слову в любом виде: «декабря», «Декабрь», «дек», «сент». Чужое слово — −1. */
function monthOf(word: string): number {
  const w = word.toLowerCase();
  const full = RU_OF.indexOf(w) >= 0 ? RU_OF.indexOf(w) : RU.indexOf(w);
  return full >= 0 || w.length < 3 || w.length > 4 ? full : RU_OF.findIndex((m) => m.startsWith(w));
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type To = Exclude<Lang, 'ru'>;
/** Одна дата или её половина: «15 декабря 2026», «15–17 декабря», «15 дек», «Декабрь 2026», «дек». */
function date(s: string, l: To): string | null {
  const m = /^(?:(\d{1,2}(?:–\d{1,2})?) )?([а-я]{3,8})\.?(?: (\d{4}))?$/i.exec(s);
  const n = m ? monthOf(m[2]) : -1;
  if (!m || n < 0) return null;
  const [, days, word, year] = m;
  const short = word.length <= 4 && !RU_OF.includes(word.toLowerCase()) && !RU.includes(word.toLowerCase());
  const month = (short ? SHORT : FULL)[l][n];
  if (!days) return year ? (l === 'kk' ? `${year} жылғы ${month}` : `${month} ${year}`) : month;
  if (l === 'kk') return `${year ? year + ' жылғы ' : ''}${days} ${month}`;
  return `${days} ${month}${year ? ' ' + year : ''}`;
}

/** Строки с числами. Порядок важен: первый подошедший образец. */
const PATTERNS: [RegExp, Record<To, string>][] = [
  [/^Через (\d+) д (\d+) ч$/, { kk: '$1 күн $2 сағаттан кейін', en: 'In $1 d $2 h' }],
  [/^Через (\d+) ч (\d+) мин$/, { kk: '$1 сағ $2 минуттан кейін', en: 'In $1 h $2 min' }],
  [/^(\d+) мин чтения$/, { kk: 'оқуға $1 мин', en: '$1 min read' }],
  [/^(\d+) фото$/, { kk: '$1 фото', en: '$1 photos' }],
  [/^(\d+) документ(?:а|ов)?$/, { kk: '$1 құжат', en: '$1 documents' }],
  [/^(\d+(?:,\d+)?) КБ$/, { kk: '$1 КБ', en: '$1 KB' }],
  [/^(\d+(?:,\d+)?) МБ$/, { kk: '$1 МБ', en: '$1 MB' }],
  [/^(\d+) место$/, { kk: '$1-орын', en: 'Place $1' }],
  [/^(\d+) из (\d+)$/, { kk: '$1 / $2', en: '$1 of $2' }],
  [/^стол (\d+)$/i, { kk: '$1-үстел', en: 'Table $1' }],
  [/^Группа (\S+)$/, { kk: '$1 тобы', en: 'Group $1' }],
  [/^Подгруппа (\S+)$/, { kk: '$1 кіші тобы', en: 'Pool $1' }],
  [/^Круг (\d+)$/, { kk: '$1-айналым', en: 'Round $1' }],
  [/^(\d+)[- ]?(?:й|ый|ой)? круг$/, { kk: '$1-айналым', en: 'Round $1' }],
  [/^1\/(\d+) финала$/, { kk: '1/$1 финал', en: '1/$1 final' }],
  [/^Места (\d+–\d+)$/, { kk: '$1-орындар', en: 'Places $1' }],
  [/^(?:Матч )?[Зз]а (\d+)-?е? место$/, { kk: '$1-орын үшін', en: 'Match for place $1' }],
  [/^до (\d+) побед$/, { kk: '$1 жеңіске дейін', en: 'first to $1 wins' }],
  [/^(\d+–\d+) лет$/, { kk: '$1 жас', en: '$1 years' }],
  [/^от (\d+) лет$/, { kk: '$1 жастан', en: 'from $1 years' }],
  [/^до (\d+) лет$/, { kk: '$1 жасқа дейін', en: 'up to $1 years' }],
  [/^от ([\d,]+)$/, { kk: '$1 бастап', en: 'from $1' }],
  [/^до ([\d,]+)$/i, { kk: '$1 дейін', en: 'up to $1' }],
];

/** Перевести строку сайта: словарь, образец с числом, дата; составная — по частям « · », « – » и «, ».
    `sense` — значение слова, когда их два: «Рейтинг» — раздел и «Рейтинг|число» — у спортсмена. */
export function siteText(s: string, lang: Lang, sense?: string): string {
  if (lang === 'ru' || !/[а-яё]/i.test(s)) return s;
  const pad = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const text = pad[2];
  const hit = (sense && WORDS[lang][`${text}|${sense}`]) || (WORDS[lang][text] ?? date(text, lang));
  if (hit !== null && hit !== undefined) return pad[1] + (/^[А-ЯЁ]/.test(text) ? cap(hit) : hit) + pad[3];
  for (const [re, to] of PATTERNS) if (re.test(text)) return pad[1] + text.replace(re, to[lang]) + pad[3];
  if (text.includes(' · ')) return pad[1] + text.split(' · ').map((p) => siteText(p, lang)).join(' · ') + pad[3];
  const range = text.split(' – ');
  if (range.length === 2) {
    const both = range.map((p) => date(p, lang));
    if (both[0] && both[1]) return pad[1] + both.join(' – ') + pad[3];
  }
  return s;
}
