/* Карточка спортсмена (ТЗ §3, экран Э0.4). ✳ 16.12.2026 (решение владельца продукта): только вошедшим — гостя уводит
   на вход и после него возвращает сюда; лист `/rating` открыт всем. */

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { signedIn } from '@/server/auth/signedIn';
import { BackLink, PageHero } from '@/views/landing/PageHero';
import { SiteFrame } from '@/views/landing/SiteFrame';
import { PlayerCardView } from '@/views/rating';

export const metadata: Metadata = {
  title: 'Карточка спортсмена — ФНТ РК',
  description: 'Рейтинг спортсмена, статистика и история изменений с основаниями.',
};

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await signedIn())) redirect('/login?next=' + encodeURIComponent('/rating/' + id));
  return (
    <SiteFrame testId="site-player">
      <PageHero title="Карточка спортсмена" kicker={<BackLink href="/rating">Весь рейтинг</BackLink>} long tabs={false} />
      <PlayerCardView userId={id} />
    </SiteFrame>
  );
}
