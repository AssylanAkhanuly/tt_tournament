import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { siteSettings } from '@/server/site/settings';
import { ContactsView } from '@/views/landing/ContactsView';

/* «Контакты» ✳ (03.12.2026, SITE.md): адрес, телефоны, почта, карта, форма обратной связи. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Контакты — Федерация настольного тенниса Республики Казахстан' };

export default async function ContactsPage() {
  return <ContactsView settings={await siteSettings(db())} />;
}
