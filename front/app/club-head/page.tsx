/* Кабинет руководителя клуба ✳ (30.11.2026, роль 23): «Организация». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClubHeadOverviewView } from '@/views/club-head';

export const metadata: Metadata = { title: 'Организация — ФНТ РК' };

export default function Page() {
  return <Suspense><ClubHeadOverviewView /></Suspense>;
}
