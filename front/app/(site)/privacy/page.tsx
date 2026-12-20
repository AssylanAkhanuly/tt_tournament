import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { siteSettings } from '@/server/site/settings';
import { PrivacyView } from '@/views/landing/PrivacyView';

/* «Политика конфиденциальности» ✳ (20.12.2026, SITE.md) — сюда ведёт регистрация. Почта — из контактов сайта. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Политика конфиденциальности — Федерация настольного тенниса Республики Казахстан' };

export default async function PrivacyPage() {
  return <PrivacyView contacts={(await siteSettings(db())).contacts} />;
}
