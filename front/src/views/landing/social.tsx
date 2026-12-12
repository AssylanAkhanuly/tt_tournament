import type { ReactNode } from 'react';

import type { SiteSettings } from '@/server/site/settings';

/* Соцсети федерации значками ✳ — подвал и страница «Контакты» (12.12.2026, просьба владельца продукта: «логотипами»).
   Адреса — из настроек сайта; пустых нет. */

export type SocialKey = keyof SiteSettings['social'];

export const SOCIAL_LABEL: Record<SocialKey, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  telegram: 'Telegram',
  tiktok: 'TikTok',
};

/** Значки соцсетей контуром, как у образца (в наборе lucide знаков брендов нет). */
const ICON: Record<SocialKey, ReactNode> = {
  facebook: <path d="M14 8h2.5V4.5H14A3.5 3.5 0 0 0 10.5 8v2.5H8V14h2.5v6H14v-6h2.5l.5-3.5h-3V8.5a.5.5 0 0 1 .5-.5Z" />,
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </>
  ),
  youtube: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <path d="m10 9 5 3-5 3V9Z" />
    </>
  ),
  telegram: <path d="M21 4 3 11l6 2.2M21 4l-3 16-9-6.8M21 4 9 13.2V19l3.2-3.4" />,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.5 2.5 2.3 4 5 4.2" />,
};

/** Заполненные соцсети в порядке подписи. */
export const socialsOf = (social: SiteSettings['social']) => (Object.keys(SOCIAL_LABEL) as SocialKey[]).filter((k) => social[k]);

export function SocialIcon({ name, className }: { name: SocialKey; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON[name]}
    </svg>
  );
}
