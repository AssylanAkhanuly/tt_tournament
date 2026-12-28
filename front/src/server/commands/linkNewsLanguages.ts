import 'server-only';

import { and, count, inArray, ne, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteNews } from '../db/schema';
import { pairNews } from '../site/newsPairs';
import type { Args, Out } from './cli';

const BATCH = 500;

/** Пары, которые текст не доказал, а снимок доказал: у обеих новостей он один и тот же (сверено 28.12.2026). Номера — `source_id`
 *  старого сайта: русская, казахская. */
const SAME_PHOTO: [number, number][] = [
  [435, 441], [500, 504], [746, 747], [769, 778], [889, 890], [975, 974], [1052, 1053], [1212, 1213], [1392, 1395], [1399, 1401],
  [1583, 1587], [1620, 1623], [1719, 1720], [1739, 1740], [1853, 1854], [1884, 1883], [1976, 1975], [1979, 1980], [2055, 2056],
  [2057, 2058], [2169, 2168], [2324, 2323], [2425, 2426], [2522, 2521], [2618, 2620], [2640, 2644], [2692, 2694], [2760, 2763],
  [2963, 2966], [3018, 3017], [3028, 3030], [3066, 3065], [3195, 3197], [3245, 3246], [3252, 3254], [3255, 3257], [3261, 3263],
  [3279, 3281], [3363, 3364], [3369, 3370], [3416, 3421], [3505, 3507], [3533, 3535], [3550, 3556], [3574, 3576], [3656, 3655],
  [3956, 3957], [3969, 3970], [4062, 4061], [4076, 4075], [4080, 4079], [4085, 4086], [4093, 4092], [4155, 4154], [4160, 4161],
  [4186, 4187], [4253, 4252], [4267, 4266], [4478, 4480], [4535, 4536], [4563, 4562], [4577, 4576], [4647, 4648], [4658, 4661],
  [4878, 4877], [4885, 4887], [4889, 4890], [4897, 4899], [4923, 4922], [5113, 5112], [5323, 5322], [5360, 5361], [5370, 5345],
  [5400, 5402], [5434, 5433], [5575, 5574], [5641, 5643], [5675, 5674], [5982, 5983], [5996, 5997], [6082, 6083], [6089, 6090],
];

/* Свести перенесённые русские и казахские новости в одну ✳ 28.12.2026 (SITE.md «Новости»; как узнаётся пара — `site/newsPairs.ts`).
   Ничего не удаляет: казахской новости записывается `story_id` русской. Уже сведённые не трогает — запускать можно повторно, после
   каждого переноса. Запуск: `npm run manage -- link_news_languages [--dry-run]`. */
export async function linkNewsLanguages(x: Exec, args: Args, out: Out) {
  const rows = await x.select().from(siteNews).where(and(ne(siteNews.source, ''), inArray(siteNews.lang, ['ru', 'kz'])));
  const size = new Map((await x.select({ s: siteNews.storyId, n: count() }).from(siteNews).groupBy(siteNews.storyId)).map((r) => [r.s, r.n]));
  const free = rows.filter((r) => size.get(r.storyId) === 1 && r.sourceId !== null);
  const bySource = new Map(free.map((r) => [r.sourceId, r]));
  const known = SAME_PHOTO.flatMap(([ru, kz]) => {
    const [a, b] = [bySource.get(ru), bySource.get(kz)];
    return a?.lang === 'ru' && b?.lang === 'kz' ? [{ ru: a.id, kz: b.id }] : [];
  });
  const joined = [...rows.filter((r) => size.get(r.storyId)! > 1).map((r) => r.id), ...known.flatMap((p) => [p.ru, p.kz])];
  const news = rows.filter((r) => r.sourceId !== null).map((r) => ({ id: r.id, sourceId: r.sourceId!, lang: r.lang, title: r.title, body: r.body, publishedOn: r.publishedOn }));
  const pairs = [...known, ...pairNews(news, joined)];
  const story = new Map(rows.map((r) => [r.id, r.storyId]));
  // Пачками, а не по одной: до базы прода и превью каждый запрос идёт по сети.
  for (let i = 0; !args['dry-run'] && i < pairs.length; i += BATCH) {
    const values = pairs.slice(i, i + BATCH).map((p) => sql`(${p.kz}::uuid, ${story.get(p.ru)!}::uuid)`);
    await x.execute(sql`update site_news n set story_id = v.story from (values ${sql.join(values, sql`, `)}) as v(id, story) where n.id = v.id`);
  }
  const kz = free.filter((r) => r.lang === 'kz').length;
  out(`Новостей на двух языках: сведено ${pairs.length}, казахских без пары ${kz - pairs.length}, сведены раньше ${(rows.length - free.length) / 2}`);
  if (args['dry-run']) out('Пробный прогон: в базу ничего не записано');
}
