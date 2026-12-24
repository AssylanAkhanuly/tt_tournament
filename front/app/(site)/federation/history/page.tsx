import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { siteSettings } from '@/server/site/settings';
import { HistoryView } from '@/views/landing/HistoryView';

/* «История / О нас» ✳ (24.12.2026, структура сайта федерации от 19.12.2026 — «1. История/О нас: История создания
   федерации»; SITE.md). Текст правит администратор федерации в «Сайт → Контакты». */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'История — Федерация настольного тенниса Республики Казахстан' };

export default async function HistoryPage() {
  return <HistoryView text={(await siteSettings(db())).history} />;
}
