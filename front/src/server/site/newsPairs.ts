/* Одна новость на двух языках ✳ 28.12.2026 (просьба владельца продукта: «их надо объединить»; SITE.md «Новости»).

   На старом сайте русская и казахская новость — две записи без связи: даже снимок загружали дважды. Пару узнаём по содержанию: вышли
   рядом, совпадают имена (в казахском тексте — с окончаниями), числа (счёт, даты), снимков в тексте поровну. Сомнение — не пара: две
   карточки вместо одной поправимы, а чужой перевод внутри новости — нет. Веса и пороги — наши, подобраны на новостях ttfrk.kz. */

import { htmlToText } from './html';

export type PairNews = { id: string; sourceId: number; lang: string; title: string; body: string; publishedOn: string };
export type Pair = { ru: string; kz: string; score: number };

/** Дальше этих пределов перевод не ищем. */
const MAX_DAYS = 5;
const MAX_IDS = 14;
/** Слабое сходство верим только переводу, заведённому сразу следом за русской: так на старом сайте и делали. */
const MIN_SCORE = 0.45;
const MIN_SCORE_NEXT = 0.32;
/** Насколько пара должна обойти второго кандидата. */
const MIN_LEAD = 0.05;

// Казахское написание → к русскому: «Құрманғалиев» и «Курмангалиев», «Қазақстан» и «Казахстан» сходятся по началу слова.
const FOLD: Record<string, string> = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и', ё: 'е', й: 'и', ы: 'и', э: 'е' };
const fold = (w: string) => [...w.toLowerCase()].map((c) => FOLD[c] ?? c).join('');
/** Окончания у языков разные — сравниваем начала слов. */
const STEM = 5;

type Doc = { names: Set<string>; words: Set<string>; title: Set<string>; numbers: Set<string>; images: number; length: number };

function docOf(n: PairNews): Doc {
  const text = htmlToText(n.body);
  const all = `${n.title}. ${text}`;
  const tokens = all.match(/[\p{L}]+/gu) ?? [];
  const stem = (w: string) => fold(w).slice(0, STEM);
  const long = tokens.filter((w) => w.length >= 4);
  return {
    names: new Set(long.filter((w) => /^\p{Lu}/u.test(w)).map(stem)),
    words: new Set(long.map(stem)),
    title: new Set((n.title.match(/[\p{L}]+/gu) ?? []).filter((w) => w.length >= 4).map(stem)),
    numbers: new Set(all.match(/\d+/g) ?? []),
    images: (n.body.match(/<img/gi) ?? []).length,
    length: text.length,
  };
}

type Weight = (key: string) => number;

/** Взвешенная доля общего: редкое имя говорит о паре больше, чем «Казахстан». */
function overlap(a: Set<string>, b: Set<string>, weight: Weight): { share: number; common: number } {
  let common = 0;
  let sa = 0;
  let sb = 0;
  for (const k of a) {
    sa += weight(k);
    if (b.has(k)) common += weight(k);
  }
  for (const k of b) sb += weight(k);
  const base = Math.min(sa, sb) * 0.6 + Math.max(sa, sb) * 0.4;
  return { share: base ? common / base : 0, common };
}

/** `joined` — id новостей, у которых перевод уже есть: слова их считаются, пару им не ищем. */
export function pairNews(news: PairNews[], joined: Iterable<string> = []): Pair[] {
  const rows = news.map((n) => ({ n, d: docOf(n), day: Date.parse(n.publishedOn + 'T00:00:00Z') / 86_400_000 })).sort((a, b) => a.n.sourceId - b.n.sourceId);
  const seen = new Map<string, number>();
  for (const { d } of rows) for (const k of new Set([...d.words, ...[...d.numbers].map((x) => '#' + x)])) seen.set(k, (seen.get(k) ?? 0) + 1);
  const idf = (k: string) => Math.log((rows.length + 1) / ((seen.get(k) ?? 0) + 1));
  const ru = rows.filter((r) => r.n.lang === 'ru');
  const kz = rows.filter((r) => r.n.lang === 'kz');
  const found: (Pair & { next: boolean })[] = [];
  for (const k of kz) {
    for (const r of ru) {
      const gap = Math.abs(k.n.sourceId - r.n.sourceId);
      const days = Math.abs(k.day - r.day);
      if (gap > MAX_IDS || days > MAX_DAYS) continue;
      const names = overlap(k.d.names, r.d.names, idf);
      const words = overlap(k.d.words, r.d.words, idf);
      const title = overlap(k.d.title, r.d.title, idf);
      const numbers = overlap(k.d.numbers, r.d.numbers, (x) => idf('#' + x));
      const ratio = Math.min(k.d.length, r.d.length) / Math.max(k.d.length, r.d.length, 1);
      const score = names.share * 0.4 + words.share * 0.3 + title.share * 0.15 + numbers.share * 0.25 + (ratio > 0.7 ? 0.08 : ratio < 0.35 ? -0.12 : 0)
        + (k.d.images === r.d.images ? (k.d.images ? 0.06 : 0.02) : 0) + (days <= 1 ? 0.05 : -0.02 * days) - gap * 0.006;
      found.push({ ru: r.n.id, kz: k.n.id, score, next: k.n.sourceId - r.n.sourceId === 1 });
    }
  }
  // Лучшая пара забирает обе новости; второй кандидат рядом по счёту — сомнение, не пара. Кругами: занятый соперник больше не мешает.
  found.sort((a, b) => b.score - a.score);
  const taken = new Set<string>(joined);
  const out: Pair[] = [];
  for (let more = true; more; ) {
    more = false;
    const open = found.filter((p) => !taken.has(p.ru) && !taken.has(p.kz));
    const scores = new Map<string, number[]>();
    for (const p of open) for (const id of [p.ru, p.kz]) scores.set(id, [...(scores.get(id) ?? []), p.score]);
    for (const p of open) {
      if (taken.has(p.ru) || taken.has(p.kz)) continue;
      // Второй после самой пары — у каждой из двух новостей.
      const rival = Math.max(...[p.ru, p.kz].map((id) => scores.get(id)!.find((_, i, all) => i !== all.indexOf(p.score)) ?? 0));
      if (p.score < (p.next ? MIN_SCORE_NEXT : MIN_SCORE) || p.score - rival < MIN_LEAD) continue;
      taken.add(p.ru);
      taken.add(p.kz);
      out.push({ ru: p.ru, kz: p.kz, score: p.score });
      more = true;
    }
  }
  return out;
}

