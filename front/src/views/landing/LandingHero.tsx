/* Первый экран главной ✳ (16.12.2026, решение владельца продукта: «скопировать образец» — toulousefc.com, первый
   экран сайта «Тулузы»). Как у образца, блок в блок: тонкая полоса сверху (ссылки слева, подпись по центру, «Контакты»
   справа), под ней большая скруглённая карточка на тёмном фоне страницы: двое игроков по центру и огромный заголовок в
   две строки — белая и золотая — поверх их ног (у образца — «BIENVENUE / AU TÉFÉCÉ»). Плитки партнёров, знак QTT, поиск
   и вход — закреплённая полоса над всей главной (`LandingTopBar`), навигация — плавающая полоса снизу (`LandingDock`);
   обычной шапки на главной нет.

   Цвета — роли образца, но не фиолетовый с жёлтым клуба, а голубой и золотой флага Казахстана (палитра Tailwind:
   `sky`, `yellow`). Гарнитура заголовка — узкая Oswald (у образца — Formula Condensed, без кириллицы).

   Игроки — Кирилл Герасименко и Санжар Жубанов лицом к зрителю (✳ 16.12.2026, прежние снимки в ударе владельцу продукта
   не понравились), WTT Contender Almaty 2026 (Flickr WTT, `wttglobal`, 1024 px), фон убран `rembg`; низ выреза закрыт
   заголовком, как у образца. Файлы — `public/landing/hero/*-figure.webp`; права —
   SITE.md. */


import { CONDENSED } from './landingStyles';

export function LandingHero() {
  return (
    <section className="relative isolate px-2 pb-2 text-white md:px-6 md:pb-6" data-testid="landing-hero">
      {/* Тонкая полоса сверху. */}
      {/* Карточка первого экрана. */}
      <div className="relative h-[calc(100svh-3rem)] min-h-[560px] overflow-hidden rounded-[28px] bg-[radial-gradient(ellipse_at_50%_35%,var(--color-sky-600)_0%,var(--color-sky-800)_45%,var(--color-sky-950)_100%)] md:h-[calc(100svh-4.5rem)] md:rounded-[40px]">
        {/* Узор карточки — те же осколки, что у страницы, чуть заметнее. */}
        <div className="absolute inset-0 bg-[url('/landing/pattern.svg')] bg-[length:120%_auto] bg-center bg-no-repeat opacity-[0.09] md:bg-cover" aria-hidden />

        {/* Двое игроков по центру, низом к краю карточки, лицом к зрителю — как двое в студии у образца. На телефоне —
            один: вдвоём они шире экрана. */}
        <div className="absolute inset-x-0 bottom-0 flex h-[90%] items-end justify-center">
          <img src="/landing/hero/gerassimenko-figure.webp" alt="Кирилл Герасименко" className="relative z-0 h-[82%] w-auto max-w-none object-contain object-bottom md:h-full md:translate-x-[6%]" fetchPriority="high" />
          <img src="/landing/hero/zhubanov-figure.webp" alt="Санжар Жубанов" className="relative z-0 h-[88%] w-auto max-w-none -translate-x-[4%] object-contain object-bottom max-md:hidden" fetchPriority="high" />
        </div>

        {/* Затемнения у низа карточки нет ✳ (16.12.2026, просьба владельца продукта). */}
        {/* Заголовок поверх ног игроков: белая строка и золотая. */}
        <h1 className={`${CONDENSED} absolute inset-x-0 bottom-[16%] z-10 m-0 text-center text-[clamp(52px,8vw,168px)] leading-[0.86] tracking-[-0.01em] md:bottom-[13%]`}>
          <span className="block text-white">Настольный</span>
          <span className="block text-yellow-400">теннис РК</span>
        </h1>
      </div>
    </section>
  );
}
