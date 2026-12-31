import Link from 'next/link';

import { MAIN_BUTTON, LIGHT_BUTTON } from './landingStyles';
import { PageHero } from './PageHero';
import { T } from '@/shared/i18n/Site';

/* Тело страницы 404 ✳ (03.12.2026; ✳ 20.12.2026 — новый вид сайта). */

export function NotFoundView() {
  return (
    <section data-testid="site-not-found">
      <PageHero title="Страница не найдена" photo="/landing/copy/pan.webp" />
      <div className="flex flex-col items-center gap-9 px-5 pt-14 text-center md:pt-20">
        <span className="text-[9.375rem] leading-[.8] font-medium tracking-[-0.08em] md:text-[17.5rem]" aria-hidden>404</span>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/" className={MAIN_BUTTON} data-testid="not-found-home"><T>На главную</T></Link>
          <Link href="/calendar" className={LIGHT_BUTTON}><T>Календарь</T></Link>
        </div>
      </div>
    </section>
  );
}
