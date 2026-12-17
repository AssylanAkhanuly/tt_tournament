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
   заголовком, как у образца. Файлы — `public/landing/hero/*-studio.webp`; права —
   SITE.md. */


import { CONDENSED } from './landingStyles';

/** Кто на первом экране и где ✳ 16.12.2026: шесть игроков сборной одной студийной серией (просьба владельца продукта:
 *  «перегенерировать снимки игроков»): портреты сделаны fal (`google/nano-banana-2.1/edit`) из настоящих снимков каждого —
 *  то же лицо и форма, стоят прямо, руки скрещены, серый студийный фон; фон убран `rembg`, все срезаны по бёдра. Стоят на
 *  нижнем крае карточки одним рядом: двое в середине — рядом, одного роста и бок о бок, без нахлёста (просьба владельца
 *  продукта), к краям — дальше; внахлёст только плечи, лица — выше
 *  заголовка. Центр по ширине и высота — доли карточки (значения наши). На телефоне — трое. */
const GROUP: { src: string; name: string; x: number; height: number; className: string }[] = [
  { src: 'romanovskaya', name: 'Ангелина Романовская', x: 8.5, height: 70, className: 'z-[1] max-md:hidden' },
  { src: 'kenzhigulov', name: 'Айдос Кенжигулов', x: 24, height: 78, className: 'z-[2] max-md:left-[20%]! max-md:h-[58%]!' },
  { src: 'gerassimenko', name: 'Кирилл Герасименко', x: 40, height: 84, className: 'z-[3] max-md:left-[50%]! max-md:h-[68%]! max-md:z-[3]' },
  { src: 'zhubanov', name: 'Санжар Жубанов', x: 61.5, height: 84, className: 'z-[3] max-md:hidden' },
  { src: 'kharki', name: 'Искендер Харки', x: 78, height: 78, className: 'z-[2] max-md:left-[80%]! max-md:h-[58%]!' },
  { src: 'torshayeva', name: 'Гузель Торшаева', x: 92, height: 70, className: 'z-[1] max-md:hidden' },
];

export function LandingHero() {
  return (
    <section className="relative isolate px-2 pb-2 text-white md:px-6 md:pb-6" data-testid="landing-hero">
      {/* Тонкая полоса сверху. */}
      {/* Карточка первого экрана. */}
      <div className="relative h-[calc(100svh-3rem)] min-h-[560px] overflow-hidden rounded-[28px] bg-[radial-gradient(ellipse_at_50%_35%,var(--color-sky-600)_0%,var(--color-sky-800)_45%,var(--color-sky-950)_100%)] md:h-[calc(100svh-4.5rem)] md:rounded-[40px]">
        {/* Узор карточки — те же осколки, что у страницы, чуть заметнее. */}
        <div className="absolute inset-0 bg-[url('/landing/pattern.svg')] bg-[length:120%_auto] bg-center bg-no-repeat opacity-[0.09] md:bg-cover" aria-hidden />

        {/* Сборная группой ✳ 16.12.2026 (просьба владельца продукта: «первый экран — много людей», образец — обложка канала
            WTT Contender Almaty 2026): трое сзади повыше, трое спереди пониже и внахлёст, заголовок — поверх переднего
            ряда. На телефоне — трое (задний центр и двое спереди), иначе фигуры мельчат. */}
        {GROUP.map((p) => (
          <img
            key={p.src}
            src={`/landing/hero/${p.src}-studio.webp`}
            alt={p.name}
            fetchPriority={p.src === 'gerassimenko' ? 'high' : 'auto'}
            className={`absolute bottom-0 w-auto max-w-none -translate-x-1/2 object-contain object-bottom ${p.className}`}
            style={{ left: `${p.x}%`, height: `${p.height}%` }}
          />
        ))}

        {/* Затемнения у низа карточки нет ✳ (16.12.2026, просьба владельца продукта). */}
        {/* Заголовок поверх ног игроков: белая строка и акцентная. Название федерации ✳ 17.12.2026 (замечание федерации
            «Это сюда» — название, как на прежнем сайте, вместо «Настольный теннис РК»; docs/refs/zamechaniya-sayt-2026-12-17.md). */}
        <h1 className={`${CONDENSED} absolute inset-x-0 bottom-[16%] z-10 m-0 px-4 text-center text-[clamp(24px,3.7vw,72px)] leading-[0.98] tracking-[-0.01em] md:bottom-[13%]`}>
          <span className="block text-white">Федерация настольного тенниса</span>
          <span className="block text-yellow-400">Республики Казахстан</span>
        </h1>
      </div>
    </section>
  );
}
