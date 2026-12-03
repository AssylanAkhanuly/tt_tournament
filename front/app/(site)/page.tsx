import type { Metadata } from 'next';

import { landingData } from '@/server/site/landing';
import { LandingView } from '@/views/landing/LandingView';

/* Корень — главная сайта федерации ✳ (30.11.2026; до того перенаправлял на /login). Данные — прямо из базы,
   страница пересобирается не чаще раза в пять минут: соревнования и рейтинг меняются по дням, а не по секундам. */

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Федерация настольного тенниса Республики Казахстан',
  description: 'Соревнования, рейтинг игроков и партнёры Федерации настольного тенниса Республики Казахстан.',
};

export default async function Home() {
  return <LandingView data={await landingData()} />;
}
