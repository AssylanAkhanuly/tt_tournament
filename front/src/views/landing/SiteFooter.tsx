import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';

import type { SiteSettings } from '@/server/site/settings';
import { Brand } from '@/shared/kit/brand';

import { SITE_NAV } from './siteNav';

/* Подвал сайта ✳ (03.12.2026): знак, все разделы колонками (как подвал ttfrk.kz), контакты и соцсети из
   настроек сайта (`server/site/settings.ts`). Чего нет в настройках, того нет и в подвале. */

const SOCIAL_LABEL: Record<keyof SiteSettings['social'], string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  telegram: 'Telegram',
  tiktok: 'TikTok',
};

export function SiteFooter({ settings }: { settings: SiteSettings }) {
  const { contacts, social } = settings;
  const links = (Object.keys(SOCIAL_LABEL) as (keyof typeof SOCIAL_LABEL)[]).filter((k) => social[k]);
  return (
    <footer className="bg-brand-950 text-white" data-testid="site-footer">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:px-8 lg:grid-cols-[1.3fr_2fr_1.2fr]">
        <div className="flex flex-col gap-4">
          <Brand inverse size="md" />
          <p className="m-0 max-w-xs text-sm text-white/60">Федерация настольного тенниса Республики Казахстан</p>
        </div>
        <nav aria-label="Разделы сайта" className="grid grid-cols-2 gap-x-6 gap-y-6 text-sm sm:grid-cols-3">
          {SITE_NAV.map((item) => (
            <div key={item.href} className="flex flex-col gap-2">
              <Link href={item.href} className="font-semibold tracking-wide text-white uppercase hover:text-brand-300">
                {item.label}
              </Link>
              {item.items?.map((i) => (
                <Link key={i.href} href={i.href} className="text-white/60 hover:text-white">
                  {i.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="flex flex-col gap-3 text-sm" data-testid="site-footer-contacts">
          {contacts.address && (
            <p className="m-0 flex gap-2 text-white/70">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /> {contacts.address}
            </p>
          )}
          {contacts.phones.map((p) => (
            <a key={p} href={`tel:${p.replace(/[^\d+]/g, '')}`} className="flex gap-2 text-white/70 hover:text-white">
              <Phone className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /> {p}
            </a>
          ))}
          {contacts.email && (
            <a href={`mailto:${contacts.email}`} className="flex gap-2 text-white/70 hover:text-white">
              <Mail className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /> {contacts.email}
            </a>
          )}
          {links.length > 0 && (
            <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
              {links.map((k) => (
                <li key={k}>
                  <a href={social[k]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-white/70 hover:text-white" data-testid={`social-${k}`}>
                    {SOCIAL_LABEL[k]} <ArrowUpRight className="size-3.5" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto m-0 max-w-7xl px-4 py-5 text-xs text-white/40 md:px-8">© {new Date().getFullYear()} ФНТ РК</p>
      </div>
    </footer>
  );
}
