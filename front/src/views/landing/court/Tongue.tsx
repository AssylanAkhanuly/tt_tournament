import Link from 'next/link';

import { QttLogoAnimated } from '../QttLogoAnimated';

/** «Язычок» образца (dribbble.com/shots/27822301): страница заходит на снимок сверху посередине, в нём знак — ссылка на
 *  главную. Родитель — `relative`. `data-logo-target` — сюда прилетает знак заставки (`LogoIntro`). */
export function Tongue() {
  return (
    <div className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2">
      <svg viewBox="0 0 300 78" className="block h-[62px] w-auto text-(--pv-page) md:h-[78px]" aria-hidden><path fill="currentColor" d="M0 0h300c-26 0-34 12-44 34-12 28-24 44-52 44H96C68 78 56 62 44 34 34 12 26 0 0 0Z" /></svg>
      <Link href="/" aria-label="На главную" className="pointer-events-auto absolute top-2 left-1/2 -translate-x-1/2 transition-opacity md:top-2.5" data-logo-target><QttLogoAnimated light className="h-9 w-auto text-sky-950 md:h-12" /></Link>
    </div>
  );
}
