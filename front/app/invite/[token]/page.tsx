/* Принятие приглашения (Э0.6). Маршрут тонкий: композиция во `views`. Страница открыта без входа. */

import type { Metadata } from 'next';

import { InviteView } from '@/views/access';

export const metadata: Metadata = { title: 'Приглашение — ФНТ РК', robots: { index: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteView token={token} />;
}
