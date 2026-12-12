import type { NewsCard } from '@/server/site/news';

import { GridBackdrop, LeadCard, SideCard } from './NewsCards';
import { CONTAINER } from './shot';

/* Первый экран главной — новости ✳ (10.12.2026, решение владельца продукта: «первая секция — новости», образец —
   «Shot News — Sport News Web Design», dribbble.com/shots/24020923). Строки «Новое:» (у образца «New Update:») нет —
   снята владельцем продукта 10.12.2026, её место заняла полоса матчей. Слева крупная новость (обложка во весь
   блок, метка и время на шторке, заголовок), справа три строками: миниатюра, автор и время, заголовок, анонс с
   «читать далее…». ✳ (11.12.2026, просьба владельца продукта: «как на странице новостей») — карточки и фон ленты
   `/news` (образец Inkbyte): сетка линий за блоком, крупная — с коралловой кнопкой в вырезе угла, три — с тёмной. */

/** `news` — четыре новости первого экрана. */
export function NewsLead({ news }: { news: NewsCard[] }) {
  const [lead, ...side] = news;
  if (!lead) return null;
  return (
    <section className="relative isolate pt-8 md:pt-[60px]" data-testid="news-lead">
      <GridBackdrop />
      <h2 className="sr-only">Новости</h2>
      <div className={CONTAINER}>
        <ul className={`m-0 grid list-none gap-8 p-0 ${side.length ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : ''}`}>
          <LeadCard n={lead} testId="news-lead-story" titleTestId="news-lead-title" />
          {side.length > 0 && (
            <li className="flex">
              <ul className="m-0 flex w-full list-none flex-col justify-between gap-6 p-0">
                {side.map((n) => (
                  <SideCard key={n.slug} n={n} testId="news-lead-item" titleTestId="news-lead-item-title" />
                ))}
              </ul>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
