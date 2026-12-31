import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';
import { T } from '@/shared/i18n/Site';

import { Cover } from './court/Cover';
import { coverOf } from './court/parts';
import { newsDate } from './format';
import { FACE, FOCUS } from './landingStyles';

/* Карточки новостей ✳ (11.12.2026; ✳ 20.12.2026 — новый вид, как на главной): крупная — карточкой, обложка сверху, под ней
   дата, заголовок и анонс; рядом с ней три строки со снимком; обычная — снимок и текст под ним. Текста поверх обложек нет:
   обложки часто афиши, и афиша видна целиком (`Cover`). */

const When = ({ iso }: { iso: string }) => <time dateTime={iso} className="text-[0.875rem] opacity-80"><T>{newsDate(iso)}</T></time>;
const HOVER = 'decoration-1 underline-offset-4 group-hover:underline';

export function NewsCardItem({ n }: { n: NewsCard }) {
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className={`${FOCUS} group flex w-full flex-col gap-4 rounded-[1.375rem] text-sky-950`}>
        <Cover src={coverOf(n.slug, n.cover)} className="aspect-[4/3] rounded-[1.375rem]" />
        <span className="flex flex-col gap-1.5"><When iso={n.publishedOn} /><span className={`${FACE} ${HOVER} line-clamp-3 pb-0.5 text-[1.25rem] leading-[1.22] md:text-[1.375rem]`} data-testid="news-card-title">{n.title}</span></span>
      </Link>
    </li>
  );
}

/** `accent` — цветом палитры: только первая новость ленты. */
export function LeadCard({ n, accent = false }: { n: NewsCard; accent?: boolean }) {
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className={`${FOCUS} group flex w-full flex-col overflow-hidden rounded-[1.75rem] ${accent ? 'bg-(--pv-accent) text-(--pv-on)' : 'bg-white text-sky-950'}`}>
        <Cover src={coverOf(n.slug, n.cover)} className="aspect-[4/3] md:aspect-[16/10]" />
        <span className="flex flex-1 flex-col gap-3 p-6 md:p-8">
          <When iso={n.publishedOn} />
          <span className={`${FACE} line-clamp-4 pb-1 text-[1.6875rem] leading-[1.1] text-balance md:text-[2.375rem]`} data-testid="news-card-title">{n.title}</span>
          {n.lead && <span className="line-clamp-2 max-w-[42rem] text-[1rem] leading-[1.5] opacity-85">{n.lead}</span>}
        </span>
      </Link>
    </li>
  );
}

export function SideCard({ n }: { n: NewsCard }) {
  return (
    <li className="flex flex-1" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className={`${FOCUS} group flex w-full items-center gap-4 rounded-[1.5rem] bg-white p-3 text-sky-950 md:gap-6`}>
        <Cover src={coverOf(n.slug, n.cover)} className="aspect-square w-28 rounded-[1rem] sm:w-44" />
        <span className="flex min-w-0 flex-col gap-2 py-1 pr-2 md:pr-4"><When iso={n.publishedOn} /><span className={`${FACE} ${HOVER} line-clamp-4 pb-0.5 text-[1.125rem] leading-[1.2] md:text-[1.4375rem]`} data-testid="news-card-title">{n.title}</span></span>
      </Link>
    </li>
  );
}
