import Link from 'next/link';

import { CONDENSED } from './landingStyles';

/* Тело страницы 404 ✳ (03.12.2026).

   ✳ 16.12.2026 (рамка и вид — по образцу toulousefc.com, как календарь): без своей подложки — на тёмном фоне рамки
   сайта; «404» огромной узкой гарнитурой золотом, заголовок — узкой прописными, кнопки — золотая и полупрозрачная. */

const BUTTON = `${CONDENSED} inline-flex h-12 items-center rounded-2xl px-6 text-sm transition-colors`;

export function NotFoundView() {
  return (
    <section className="pt-20 pb-28 text-white md:pt-28" data-testid="site-not-found">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-8 px-4 py-16 text-center md:px-8 md:py-24">
        <div className={`${CONDENSED} text-[clamp(140px,26vw,320px)] leading-[0.85] text-yellow-400`} aria-hidden>
          404
        </div>
        <h1 className={`${CONDENSED} m-0 text-[clamp(36px,6vw,80px)] leading-[0.9]`}>Страница не найдена</h1>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/" className={`${BUTTON} bg-yellow-400 text-sky-950 hover:bg-yellow-300`} data-testid="not-found-home">
            На главную
          </Link>
          <Link href="/calendar" className={`${BUTTON} bg-white/10 text-white hover:bg-white/20`}>
            Календарь
          </Link>
        </div>
      </div>
    </section>
  );
}
