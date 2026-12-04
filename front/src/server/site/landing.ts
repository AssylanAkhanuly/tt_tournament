import 'server-only';

import { revalidatePath } from 'next/cache';

import { db } from '../db/client';
import { localToday } from '../http/drf';
import { federationBlock, type FederationBlock } from './federationBlock';
import { mediaBlock, type MediaBlock } from './mediaBlock';
import { newsFeed, type NewsCard } from './news';
import { sportBlock, type SportBlock } from './sportBlock';

/* Данные главной страницы сайта ✳ (30.11.2026, «ТЗ новый сайт» §4 «Главная страница»; SITE.md). С 03.12.2026
   главная собирается из блоков, у каждого — свой модуль: спорт (соревнования, сборная, рейтинг —
   `sportBlock.ts`), новости (`news.ts`), федерация (баннер, партнёры, контакты — `federationBlock.ts`), медиа
   (галерея, видео — `mediaBlock.ts`). Новый блок — поле здесь и свой модуль. */

export type { LandingLeader, LandingTournament, SportBlock } from './sportBlock';

export type LandingData = { sport: SportBlock; news: NewsCard[]; federation: FederationBlock; media: MediaBlock };

/** Новостей на главной ✳ 04.12.2026 (раскладка USA TODAY): до трёх в первом экране (когда своих баннеров нет),
 *  четыре в полосе над ним, шесть плитками «Не пропустите», шесть строками «Главное». Раскладка — `LandingView`. */
const NEWS = 19;

export async function landingData(today = localToday()): Promise<LandingData> {
  const x = db();
  const [sport, feed, federation, media] = await Promise.all([
    sportBlock(today),
    newsFeed(x, { page: 1, pageSize: NEWS }),
    federationBlock(x),
    mediaBlock(x),
  ]);
  return { sport, news: feed.results, federation, media };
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
