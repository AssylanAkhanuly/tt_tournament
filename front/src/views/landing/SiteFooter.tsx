import { Copyright } from 'lucide-react';
import Link from 'next/link';

import type { SiteSettings } from '@/server/site/settings';
import { Brand } from '@/shared/kit/brand';

import { CONTAINER } from './shot';
import { SITE_NAV } from './siteNav';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

/* Подвал сайта ✳ (03.12.2026): знак, разделы колонками, соцсети из настроек сайта (`server/site/settings.ts`).

   ✳ 10.12.2026 — по образцу «Shot News» (решение владельца продукта: «шаблон — на 100 %»): слева знак, подпись
   федерации и значки соцсетей; справа три колонки разделов — «Федерация», «Соревнования», «Ещё»; черта и строка «©».
   Адреса и телефонов в подвале больше нет — у образца их нет; они на странице «Контакты». */

/** Три колонки образца из разделов сайта: две группы меню и «Ещё» — разделы без подменю. */
const COLUMNS = [
  ...SITE_NAV.filter((i) => i.items).map((i) => ({ title: i.label, links: i.items! })),
  { title: 'Ещё', links: SITE_NAV.filter((i) => !i.items).map(({ href, label }) => ({ href, label })) },
];

export function SiteFooter({ settings }: { settings: SiteSettings }) {
  const { social } = settings;
  const links = socialsOf(social);
  return (
    <footer className="bg-brand-950 text-white" data-testid="site-footer">
      <div className={`${CONTAINER} grid gap-12 pt-14 pb-12 md:pt-[72px] lg:grid-cols-[minmax(0,1fr)_auto]`}>
        <div className="flex flex-col gap-7">
          <Brand inverse size="md" />
          <p className="m-0 max-w-sm text-[15px] leading-relaxed text-white/90">Федерация настольного тенниса Республики Казахстан</p>
          {links.length > 0 && (
            <ul className="m-0 flex list-none gap-4 p-0">
              {links.map((k) => (
                <li key={k}>
                  <a href={social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="flex text-white hover:text-white/70" data-testid={`social-${k}`}>
                    <SocialIcon name={k} className="size-6" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <nav aria-label="Разделы сайта" className="grid grid-cols-2 gap-x-16 gap-y-10 sm:grid-cols-3 lg:gap-x-24">
          {COLUMNS.map((c) => (
            <div key={c.title} className="flex flex-col gap-6">
              <span className="text-lg font-medium">{c.title}</span>
              {c.links.map((l) => (
                <Link key={l.href + l.label} href={l.href} className="text-base text-white/90 hover:text-white">
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className={CONTAINER}>
        <p className="m-0 flex items-center gap-2 border-t border-white/60 py-12 text-base text-white/90">
          <Copyright className="size-5" aria-hidden /> ФНТ РК, {new Date().getFullYear()}. Все права защищены
        </p>
      </div>
    </footer>
  );
}
