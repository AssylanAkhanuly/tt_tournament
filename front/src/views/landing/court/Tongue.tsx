import Link from 'next/link';

import { QttLogoAnimated } from '../QttLogoAnimated';

/** «Язычок» образца (dribbble.com/shots/27822301): страница заходит на снимок сверху посередине, в нём знак. Ссылка на
 *  главную — весь язычок по его форме ✳ 28.12.2026 (просьба владельца продукта), снимок по бокам от него нажатий не теряет. Родитель — `relative`. `data-logo-target` — сюда прилетает знак заставки (`LogoIntro`). */
export function Tongue() {
  return (
    <Link href="/" aria-label="На главную" className="pointer-events-none absolute top-0 left-1/2 z-10 block -translate-x-1/2 rounded-b-[1.75rem] outline-offset-2 outline-sky-950 focus-visible:outline-2" data-testid="site-home">
      <svg viewBox="0 0 300 78" className="block h-[3.875rem] w-auto text-(--pv-page) md:h-[4.875rem]" aria-hidden><path className="pointer-events-auto" fill="currentColor" d="M0 0h300c-26 0-34 12-44 34-12 28-24 44-52 44H96C68 78 56 62 44 34 34 12 26 0 0 0Z" /></svg>
      <span className="pointer-events-auto absolute top-2 left-1/2 -translate-x-1/2 transition-opacity md:top-2.5" data-logo-target><QttLogoAnimated light className="h-9 w-auto text-sky-950 md:h-12" /></span>
    </Link>
  );
}
