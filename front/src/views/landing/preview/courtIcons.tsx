/* Значки варианта 1 ✳ 20.12.2026 (просьба владельца продукта: «значки на всей странице — по брендбуку»): своё семейство из
   знака QTT вместо готового набора. Сетка 24, линия 2 со скруглёнными концами, и в каждом — мяч знака, голубой: он
   запускает стрелку, лежит в кубке, отмечает место. Цвет линии — текста, мяч перекрашивает `--ball`. Новый значок — ещё
   одна запись здесь. */

import type { ReactNode } from 'react';

type IconProps = { className?: string };

const Ball = ({ x, y, r = 2.4 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} r={r} stroke="none" className="fill-(--ball,var(--color-sky-400))" />;

function icon(body: ReactNode, name: string) {
  function Icon({ className = 'size-5' }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {body}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

/* Направления: стрелка вылетает из мяча. */
export const IconOpen = icon(<><Ball x={5.4} y={18.6} r={2.6} /><path d="M9.6 14.4 18.5 5.5M10.5 5.5h8v8" /></>, 'IconOpen');
export const IconNext = icon(<><Ball x={4} y={12} r={2.5} /><path d="M9.5 12H21M15.2 6.2 21 12l-5.8 5.8" /></>, 'IconNext');
export const IconPrev = icon(<><Ball x={20} y={12} r={2.5} /><path d="M14.5 12H3M8.8 6.2 3 12l5.8 5.8" /></>, 'IconPrev');
export const IconMenu = icon(<><path d="M4 6.5h16M4 12h8.5M4 17.5h16" /><Ball x={17.6} y={12} r={2.5} /></>, 'IconMenu');
export const IconClose = icon(<path d="m6 6 12 12M18 6 6 18" />, 'IconClose');

/* Люди: голова — мяч. */
export const IconUser = icon(<><Ball x={12} y={7.6} r={4} /><path d="M4.5 20.5c.5-4.2 3.5-6.4 7.5-6.4s7 2.2 7.5 6.4" /></>, 'IconUser');
export const IconTeam = icon(<><Ball x={12} y={7.4} r={3.4} /><path d="M6.6 20c.3-4.1 2.4-6.2 5.4-6.2s5.1 2.1 5.4 6.2M4.9 11.6a2.3 2.3 0 1 1 1.3-4.2M19.1 11.6a2.3 2.3 0 1 0-1.3-4.2M1.8 18c.1-1.9.8-3.2 2.2-3.8M22.2 18c-.1-1.9-.8-3.2-2.2-3.8" /></>, 'IconTeam');
export const IconMen = icon(<><circle cx="9.8" cy="14.2" r="6.3" /><Ball x={9.8} y={14.2} r={2.5} /><path d="M14.4 9.6 20.5 3.5M15 3.5h5.5V9" /></>, 'IconMen');
export const IconWomen = icon(<><circle cx="12" cy="8.6" r="6.1" /><Ball x={12} y={8.6} r={2.5} /><path d="M12 14.7v7M8.6 18.4h6.8" /></>, 'IconWomen');

/* Разделы. */
export const IconNews = icon(<><path d="M16.5 20.5H6.6A2.6 2.6 0 0 1 4 17.9V5.5A1.5 1.5 0 0 1 5.5 4h9.5a1.5 1.5 0 0 1 1.5 1.5V18a2.25 2.25 0 0 0 4.5 0V9.5h-4.5M7.8 13.7h5M7.8 17h5" /><Ball x={10.3} y={8.8} r={2.3} /></>, 'IconNews');
export const IconTrophy = icon(<><path d="M7 3.5h10V9a5 5 0 0 1-10 0V3.5ZM7 5.5H3.6v1a3.6 3.6 0 0 0 3.6 3.6M17 5.5h3.4v1a3.6 3.6 0 0 1-3.6 3.6M12 14v3.5M8 20.5c.2-2 1.6-3 4-3s3.8 1 4 3H8Z" /><Ball x={12} y={7.8} r={2.2} /></>, 'IconTrophy');
export const IconRating = icon(<><path d="M5 20.5V16M12 20.5V13M19 20.5V10.5M3.8 11.2C8.6 10.9 12.6 9 15.4 5.9" /><Ball x={18.4} y={4.6} r={2.5} /></>, 'IconRating');
export const IconPhoto = icon(<><path d="M3.5 9a2.5 2.5 0 0 1 2.5-2.5h1.7L9.3 4h5.4l1.6 2.5H18A2.5 2.5 0 0 1 20.5 9v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17V9Z" /><Ball x={12} y={12.8} r={3.2} /></>, 'IconPhoto');
export const IconFlag = icon(<><path d="M5 21.5V3.5M5 4.5h15.2l-2.6 5.2 2.6 5.3H5" /><Ball x={10.9} y={9.7} r={2.5} /></>, 'IconFlag');

/* Сведения. */
export const IconDate = icon(<><rect x="3.5" y="5" width="17" height="15.5" rx="3.5" /><path d="M8 2.8V7M16 2.8V7M3.7 10.4h16.6" /><Ball x={15.6} y={15.4} r={2.2} /></>, 'IconDate');
export const IconPlace = icon(<><path d="M12 21.5s7.2-5.8 7.2-11.6a7.2 7.2 0 1 0-14.4 0c0 5.8 7.2 11.6 7.2 11.6Z" /><Ball x={12} y={9.9} r={2.7} /></>, 'IconPlace');
export const IconPhone = icon(<><path d="M6.7 3.5h2.4c.5 0 .9.3 1 .7l1.1 3.3c.1.4 0 .8-.3 1.1L9.3 10.1a11.7 11.7 0 0 0 4.6 4.6l1.5-1.6c.3-.3.7-.4 1.1-.3l3.3 1.1c.4.1.700.5.700 1v2.4a3.2 3.2 0 0 1-3.4 3.2C10.2 19.9 4.1 13.8 3.5 6.9A3.2 3.2 0 0 1 6.7 3.5Z" /><Ball x={17.6} y={6.4} r={2.5} /></>, 'IconPhone');
export const IconMail = icon(<><rect x="3" y="4.8" width="18" height="14.4" rx="3.5" /><path d="m4.2 7.2 5 4M19.8 7.2l-5 4" /><Ball x={12} y={12.9} r={2.4} /></>, 'IconMail');
export const IconLive = icon(<><Ball x={12} y={12} r={2.8} /><path d="M7.9 16.1a5.8 5.8 0 0 1 0-8.2M16.1 7.9a5.8 5.8 0 0 1 0 8.2M4.6 19.4a10.5 10.5 0 0 1 0-14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" /></>, 'IconLive');
