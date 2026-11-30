/* Редактор новости ✳ (30.11.2026, flows/01 Э1.14): `/dashboard/news/new` — новая, иначе — по id. */

import type { Metadata } from 'next';

import { AdminNewsEditView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Новость — ФНТ РК' };

export default async function NewsEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminNewsEditView id={id === 'new' ? null : id} />;
}
