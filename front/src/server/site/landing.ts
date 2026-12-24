import 'server-only';

import { revalidatePath } from 'next/cache';

import { db } from '../db/client';
import { localToday } from '../http/drf';
import { mediaBlock, type MediaBlock } from './mediaBlock';
import { newsFeed, type NewsCard } from './news';
import { matchesAhead, nextOf, type LandingMatch } from './nextMatch';
import { sportBlock, type SportBlock } from './sportBlock';

/* Данные главной страницы сайта ✳ (30.11.2026, «ТЗ новый сайт» §4 «Главная страница»; SITE.md). С 03.12.2026
   главная собирается из блоков, у каждого — свой модуль: спорт (соревнования, сборная, рейтинг —
   `sportBlock.ts`), новости (`news.ts`), медиа (галерея, видео — `mediaBlock.ts`), ✳ 10.12.2026 матчи — полоса под шапкой и «Ближайший
   матч» (`nextMatch.ts`). Новый блок — поле здесь и свой модуль. Баннеры, партнёры и контакты (`federationBlock.ts`) с
   главной сняты 10.12.2026 вместе с раскладкой «Shot News» — модуль остался, его читают свои страницы. */

export type { LandingAthlete, LandingLeader, LandingTeam, LandingTournament, SportBlock } from './sportBlock';

export type { LandingMatch, MatchSide } from './nextMatch';

export type LandingData = { sport: SportBlock; news: NewsCard[]; media: MediaBlock; matches: LandingMatch[]; nextMatch: LandingMatch | null };

/** Новостей на главной ✳ 10.12.2026 (раскладка «Shot News»): четыре в первом экране, четыре «В центре внимания» и до
 *  четырёх в строке «Новое:». Место «Latest news» образца заняли соревнования. Раскладка — `LandingView`. */
const NEWS = 12;

export async function landingData(today = localToday()): Promise<LandingData> {
  const x = db();
  const [sport, feed, media] = await Promise.all([sportBlock(today), newsFeed(x, { page: 1, pageSize: NEWS }), mediaBlock(x)]);
  const matches = await matchesAhead(x, sport.upcoming);
  return { sport, news: feed.results, media, matches, nextMatch: nextOf(matches) };
}

/** Главная пересобирается раз в 5 минут; новость, отмена, перенос и правка контента сайта видны на ней сразу
 *  ✳ 30.11.2026. Вне Next (тесты, команды) пересборки нет — вызов молча ничего не делает. */
export function refreshLanding() {
  try {
    revalidatePath('/');
  } catch {
    // вне запроса Next
  }
}
