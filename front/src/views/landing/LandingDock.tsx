'use client';

import { Popover } from '@heroui/react';
import { ArrowRight, House, LayoutGrid, Trophy, TrendingUp, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import type { LandingTournament } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';
import { CONDENSED } from '@/shared/ui/SiteKit';

import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

/* Плавающая навигация главной ✳ (16.12.2026, образец — toulousefc.com: жёлтая полоса снизу по центру «Home · Match ·
   Play · Équipes · Plus» и блок «Prochain match» рядом). Висит над страницей при прокрутке, обычной шапки на главной
   нет. «Ещё» раскрывает разделы сайта окном HeroUI над полосой (✳ 16.12.2026 — как «Plus sur le club» образца, см. ниже).
   Справа — ближайший турнир. ✳ 20.12.2026 только на телефоне и планшете: на широком экране разделы — в шапке. */

const TABS = [
  { href: '/', label: 'Главная', Icon: House },
  { href: '/competitions', label: 'Турниры', Icon: Trophy },
  { href: '/teams', label: 'Сборные', Icon: UsersRound },
  { href: '/rating', label: 'Рейтинг', Icon: TrendingUp },
];

const TAB = 'flex w-14 flex-col items-center gap-1 rounded-xl py-1.5 font-[family-name:var(--font-poster)] text-[11px] font-bold uppercase transition-colors hover:bg-current/10 md:w-16 md:text-xs';

const day = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

/** Карточки «Ещё»: раздел и снимок ✳ 16.12.2026 — все шесть одним видом: настоящие снимки WTT Contender Almaty 2026 во всю
 *  карточку (`public/landing/more`), `at` — какой частью снимка карточка смотрит (на человека, а не на пустую стену). */
const MORE: { href: string; label: string; photo: string; at: string }[] = [
  { href: '/federation', label: 'Федерация', photo: '/landing/more/federation.webp', at: '72% 30%' },
  { href: '/news', label: 'Новости', photo: '/landing/more/news.webp', at: '82% 30%' },
  { href: '/competitions', label: 'Турниры', photo: '/landing/more/competitions.webp', at: '64% 40%' },
  { href: '/teams', label: 'Сборные', photo: '/landing/more/teams.webp', at: '45% 30%' },
  { href: '/rating', label: 'Рейтинг', photo: '/landing/more/rating.webp', at: '64% 40%' },
  { href: '/gallery', label: 'Галерея', photo: '/landing/more/gallery.webp', at: '50% 50%' },
];
/** Красные кнопки под карточками — разделы без снимка. */
const BUTTONS: [string, string][] = [
  ['/calendar', 'Календарь'],
  ['/documents', 'Документы'],
  ['/contacts', 'Контакты'],
];
const PARTNER_LOGOS = 8;

export function LandingDock({ next, partners = [], social }: { next: LandingTournament | null; partners?: PartnerGroup[]; social?: SiteSettings['social'] }) {
  const socials = social ? socialsOf(social) : [];
  const logos = partners.flatMap((g) => g.partners).filter((p) => p.logo).slice(0, PARTNER_LOGOS);
  // Текущий раздел подчёркнут — на всех страницах сайта ✳ 16.12.2026 (рамка сайта по образцу).
  const path = usePathname() ?? '/';
  const current = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
  return (
    <nav aria-label="Разделы" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-2 md:bottom-5 lg:hidden" data-testid="landing-dock">
      <div className="flex items-stretch overflow-hidden rounded-2xl group-has-data-sand/site:ring-1 group-has-data-sand/site:ring-white/25 shadow-[0_18px_40px_-12px_color-mix(in_srgb,var(--color-sky-950)_70%,transparent)]">
        <div className="flex items-center gap-0.5 bg-sky-400 px-1.5 py-1 text-sky-950 group-has-data-sand/site:bg-sky-950 group-has-data-sand/site:text-white">
          {TABS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={`${TAB} ${current(href) ? 'after:mt-0.5 after:h-0.5 after:w-4 after:rounded-full after:bg-current' : ''}`} aria-current={current(href) ? 'page' : undefined} data-testid="dock-tab">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              {label}
            </Link>
          ))}
          <Popover>
            <Popover.Trigger className={`${TAB} cursor-pointer`} data-testid="dock-more">
              <LayoutGrid className="size-5" strokeWidth={1.75} aria-hidden />
              Ещё
            </Popover.Trigger>
            {/* «Ещё» — как «Plus sur le club» образца ✳ 16.12.2026 (просьба владельца продукта): золотой заголовок, ряд высоких
                карточек-снимков с крупной подписью узкой прописными, под чертой — красные кнопки со стрелкой и «Следите за
                нами» золотыми значками, под второй — логотипы партнёров. */}
            <Popover.Content placement="top" className="rounded-[28px] bg-sky-900 text-white shadow-[0_24px_60px_-20px_color-mix(in_srgb,var(--color-sky-950)_90%,transparent)] ring-1 ring-white/10">
              <Popover.Dialog className="w-[min(94vw,1080px)] p-0" aria-label="Все разделы" data-testid="dock-menu">
                <div className="px-5 pt-6 pb-5 md:px-9 md:pt-8">
                  <p className={`${CONDENSED} m-0 mb-4 text-lg text-yellow-400 md:text-xl`}>Ещё о федерации</p>
                  <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6 md:gap-3">
                    {MORE.map((c) => (
                      <Link key={c.href} href={c.href} className="group relative isolate flex h-36 items-end justify-center overflow-hidden rounded-3xl bg-sky-900 pb-4 md:h-72 md:pb-6">
                        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public */}
                        <img src={c.photo} alt="" style={{ objectPosition: c.at }} className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
                        {/* Подпись — по низу на шторке: лица на снимках не закрывает. */}
                        <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,transparent_40%,color-mix(in_srgb,var(--color-sky-950)_88%,transparent)_100%)]" />
                        <span className={`${CONDENSED} px-2 text-center text-base leading-[0.95] text-white drop-shadow-[0_2px_8px_color-mix(in_srgb,black_60%,transparent)] md:text-[26px]`}>{c.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-5 md:px-9">
                  {BUTTONS.map(([href, label]) => (
                    <Link key={href} href={href} className={`${CONDENSED} flex h-12 min-w-40 flex-1 items-center justify-between gap-3 rounded-2xl bg-rose-600 px-5 text-base text-white transition hover:bg-rose-500 md:max-w-xs md:text-lg`}>
                      {label} <ArrowRight className="size-5" aria-hidden />
                    </Link>
                  ))}
                  <Link href="/login" className={`${CONDENSED} flex h-12 min-w-32 items-center justify-between gap-3 rounded-2xl bg-yellow-400 px-5 text-base text-sky-950 transition hover:bg-yellow-300 md:text-lg`}>
                    Войти <ArrowRight className="size-5" aria-hidden />
                  </Link>
                  {socials.length > 0 && (
                    <span className="flex items-center gap-4 md:ml-auto">
                      <span className={`${CONDENSED} text-sm text-white`}>Следите за нами</span>
                      {socials.map((k) => (
                        <a key={k} href={social?.[k] ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="text-yellow-400 transition hover:text-yellow-300">
                          <SocialIcon name={k} className="size-6" />
                        </a>
                      ))}
                    </span>
                  )}
                </div>
                {logos.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 border-t border-white/10 px-5 py-4">
                    {logos.map((p) => (
                      <a key={p.id} href={p.url || '/partners'} target={p.url ? '_blank' : undefined} rel="noopener noreferrer" title={p.name} className="flex h-12 w-20 items-center justify-center rounded-xl bg-white p-2 transition hover:scale-105">
                        {/* eslint-disable-next-line @next/next/no-img-element -- логотип партнёра */}
                        <img src={p.logo!} alt={p.name} className="max-h-full max-w-full object-contain" />
                      </a>
                    ))}
                  </div>
                )}
              </Popover.Dialog>
            </Popover.Content>
          </Popover>
        </div>
        {next && (
          <Link href={`/competitions/${next.id}`} className="relative flex flex-col items-center justify-center gap-0.5 min-w-[8.5rem] bg-sky-800 px-4 pt-3.5 pb-1.5 text-white transition-colors hover:bg-sky-700 max-sm:hidden" data-testid="dock-next">
            <span className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-md bg-yellow-400 px-1.5 py-px font-[family-name:var(--font-poster)] text-[9px] font-bold whitespace-nowrap text-sky-950 uppercase">Ближайший турнир</span>
            <span className="font-[family-name:var(--font-poster)] text-lg leading-none font-bold text-yellow-400">{next.startsOn ? day.format(new Date(`${next.startsOn}T00:00:00Z`)) : '—'}</span>
            <span className="max-w-28 truncate text-[11px] text-white/80">{next.city || next.name}</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
