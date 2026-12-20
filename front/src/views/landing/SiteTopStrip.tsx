import Link from 'next/link';

import { CONDENSED } from './landingStyles';

/* Тонкая полоса над страницей ✳ (16.12.2026, образец — toulousefc.com: «La boutique · La billetterie · Entreprises»,
   девиз по центру, «Nous contacter»): ссылки слева, название федерации золотым строго по центру (у образца — девиз;
   девиза у федерации нет — не выдумываем), «Контакты» справа. Три колонки — подпись по центру экрана, как бы ни
   разнились ширины ссылок. На всех страницах сайта (`SiteChrome`). */

const LINKS = [
  { href: '/calendar', label: 'Календарь' },
  { href: '/rating', label: 'Рейтинг' },
  { href: '/documents', label: 'Документы' },
];

export function SiteTopStrip() {
  return (
    <div className={`${CONDENSED} relative z-30 grid h-10 grid-cols-[1fr_auto_1fr] items-center gap-4 px-3 text-sm tracking-wide text-white max-md:grid-cols-1 max-md:text-center md:h-12 md:px-24 md:text-base`} data-testid="site-top-strip">
      <nav aria-label="Быстрые ссылки" className="flex gap-4 max-md:hidden">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="transition-colors hover:text-yellow-400">
            {l.label}
          </Link>
        ))}
      </nav>
      <span className="truncate text-yellow-400">Федерация настольного тенниса Республики Казахстан</span>
      <Link href="/contacts" className="justify-self-end transition-colors hover:text-yellow-400 max-md:hidden">
        Контакты
      </Link>
    </div>
  );
}
