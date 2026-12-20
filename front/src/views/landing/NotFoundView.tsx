import Link from 'next/link';

import { DARK_BUTTON, LIGHT_BUTTON } from './landingStyles';
import { PageHero } from './PageHero';

/* Тело страницы 404 ✳ (03.12.2026; ✳ 20.12.2026 — новый вид сайта). */

export function NotFoundView() {
  return (
    <section data-testid="site-not-found">
      {/* Адрес незнакомый, и скрипт темы принял его за кабинет: снимаем тёмную тему до первой отрисовки. */}
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.remove('dark')" }} />
      <PageHero title="Страница не найдена" tabs={false} photo="/landing/copy/pan.webp" />
      <div className="flex flex-col items-center gap-9 px-5 pt-14 text-center md:pt-20">
        <span className="text-[150px] leading-[.8] font-medium tracking-[-0.08em] md:text-[280px]" aria-hidden>404</span>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/" className={DARK_BUTTON} data-testid="not-found-home">На главную</Link>
          <Link href="/calendar" className={LIGHT_BUTTON}>Календарь</Link>
        </div>
      </div>
    </section>
  );
}
