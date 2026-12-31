/* Подвал сайта ✳ 20.12.2026 (образец — dribbble.com/shots/27822301): знак, разделы, контакты, соцсети значками. Один на главную
   и остальные страницы; контакты и ссылки — настройки сайта («Сайт → Контакты»). ✳ 29.12.2026 (замечание федерации) под знаком — полное название, без цветных плашек. */

import Link from 'next/link';

import type { SiteSettings } from '@/server/site/settings';
import { T } from '@/shared/i18n/Site';

import { SOCIAL_LABEL, SocialIcon, socialsOf } from '../social';
import { LOGO } from './parts';

const FOOT_TITLE = 'mb-2 text-[1.125rem] font-medium text-sky-950';
// ✳ 24.12.2026 — по структуре сайта федерации: «Федерация» — история, руководство, документы, партнёры; «Спорт» — новости и
// медиа, мероприятия, спортсмены, рейтинг.
const ABOUT = [['/federation/history', 'История'], ['/federation', 'Руководство'], ['/documents', 'Документы'], ['/partners', 'Партнёры']];
const SPORT = [['/news', 'Новости'], ['/videos', 'Видео'], ['/gallery', 'Фотогалерея'], ['/competitions', 'Соревнования'], ['/teams', 'Спортсмены'], ['/coaches', 'Тренеры'], ['/rating', 'Рейтинг']];

export function Footer({ settings }: { settings: SiteSettings }) {
  const links = socialsOf(settings.social);
  const { address, phones, email } = settings.contacts;
  const list = 'flex flex-col gap-2.5 text-[0.9375rem] text-neutral-700';
  return (
    <footer className="mt-14 rounded-[1.75rem] bg-white px-5 py-9 md:mt-20 md:px-10 md:py-12" data-testid="site-footer">
      <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_minmax(0,1.5fr)]">
        <div className="flex flex-col justify-between gap-12">
          {/* eslint-disable-next-line @next/next/no-img-element -- знак из кита */}
          <img src={LOGO} alt="QAZ TABLE TENNIS" className="h-14 w-fit" />
          <p className="m-0 max-w-sm text-[1.5rem] leading-[1.3] font-medium tracking-[-0.03em] text-balance text-sky-950" data-testid="footer-name"><T>Федерация настольного тенниса Республики Казахстан</T></p>
        </div>
        <nav aria-label="Спорт" className={list}><span className={FOOT_TITLE}><T>Спорт</T></span>{SPORT.map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950"><T>{l}</T></Link>)}</nav>
        <nav aria-label="Федерация" className={list}><span className={FOOT_TITLE}><T>Федерация</T></span>{ABOUT.map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950"><T>{l}</T></Link>)}</nav>
        <div className={list}>
          <span className={FOOT_TITLE}><T>Контакты</T></span>
          {address && <span>{address}</span>}
          {phones.map((p) => <a key={p} href={`tel:${p.replace(/[^+\d]/g, '')}`}>{p}</a>)}
          {email && <a href={`mailto:${email}`}>{email}</a>}
          <Link href="/contacts" className="mt-3 flex h-12 w-fit items-center rounded-full bg-(--pv-accent) text-(--pv-on) px-6 font-medium transition-colors hover:bg-[color-mix(in_srgb,var(--pv-accent)_84%,black)]"><T>Написать</T></Link>
        </div>
      </div>
      {/* Соцсети — значками в нижней строке ✳ 20.12.2026 (просьба владельца продукта). */}
      <div className="mt-10 flex flex-col items-center gap-5 border-t border-sky-950/12 pt-6 text-center text-[0.8125rem] text-neutral-600 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:text-left">
        <span className="max-lg:order-last">© {new Date().getFullYear()} <T>Федерация настольного тенниса Республики Казахстан</T></span>
        <span className="flex gap-1 max-lg:order-first" data-testid="footer-social">
          {links.map((k) => <a key={k} href={settings.social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} title={SOCIAL_LABEL[k]} className="flex size-11 items-center justify-center rounded-full text-sky-950 outline-sky-950 transition-colors hover:text-(--pv-hover) focus-visible:outline-2"><SocialIcon name={k} className="size-7" /></a>)}
        </span>
        <Link href="/privacy" className="hover:text-sky-950 lg:justify-self-end"><T>Политика конфиденциальности</T></Link>
      </div>
    </footer>
  );
}
