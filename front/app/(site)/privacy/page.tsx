import type { Metadata } from 'next';

import { PrivacyView } from '@/views/landing/PrivacyView';

/* «Защита персональных данных» ✳ (20.12.2026, SITE.md) — сюда ведёт регистрация. */

export const metadata: Metadata = { title: 'Защита персональных данных — Федерация настольного тенниса Республики Казахстан' };

export default function PrivacyPage() {
  return <PrivacyView />;
}
