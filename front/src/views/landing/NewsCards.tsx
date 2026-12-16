import { ArrowUpRight, Clock } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { Pic } from './shot';
import { CONDENSED } from './landingStyles';

/* Карточки новостей ✳ (11.12.2026, образец — «Inkbyte — News Portal Website», dribbble.com/shots/25970635;
   SITE.md «Новости»). Обложка со скруглёнными углами, правый нижний угол вырезан, в вырезе — квадратная кнопка
   со стрелкой. Вырез — квадрат цвета подложки (`--notch`) со скруглённым левым верхним углом и два «обратных»
   уголка из радиального градиента, чтобы край обложки огибал кнопку. Одна разметка на ленту `/news`, «Ещё новости»
   под новостью, первый экран главной и «В центре внимания» ✳ (11.12.2026, просьба владельца продукта: «главная —
   как новости»).

   ✳ 16.12.2026 (рамка сайта — по образцу toulousefc.com, как календарь): карточки ленты тёмные — обложка со скруглением
   образца, стрелка — жёлтым кругом в углу (вырез `Notch` остался «Соревнованиям»), заголовок узкой гарнитурой
   прописными, анонс и дата — полупрозрачным белым. */

/** Вырез с кнопкой. Родитель задаёт `--notch` (цвет подложки), `--s` (сторона выреза) и `--r` (радиус). `inset` —
    кнопка с полем и снизу-справа: вырез стоит в скруглённом углу внешней карточки (`/competitions`), и без поля
    угол карточки срезал бы кнопку ✳ 11.12.2026. */
export function Notch({ button, inset }: { button: string; inset?: boolean }) {
  // Каждая часть выреза на 1 px заходит за край и на соседнюю: при дробных пикселях (масштаб 125 %) иначе между
  // ними и по краю просвечивает снимок тонкой чертой ✳ 11.12.2026. Верхний левый угол частей не сдвигается — форма та же.
  const inverse = 'pointer-events-none absolute size-[calc(var(--r)+1px)] bg-[radial-gradient(circle_at_0_0,transparent_var(--r),var(--notch)_calc(var(--r)+0.5px))]';
  return (
    <>
      <span className={`${inverse} right-[calc(var(--s)-1px)] -bottom-px`} aria-hidden />
      <span className={`${inverse} -right-px bottom-[calc(var(--s)-1px)]`} aria-hidden />
      <span className={`absolute -right-px -bottom-px flex size-[calc(var(--s)+1px)] items-end justify-end rounded-tl-[var(--r)] bg-[var(--notch)] ${inset ? 'pr-[calc(0.5rem+1px)] pb-[calc(0.5rem+1px)]' : 'pr-px pb-px'}`} aria-hidden>
        <span
          className={`flex items-center justify-center rounded-[calc(var(--r)-0.25rem)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${inset ? 'size-[calc(var(--s)-1rem)]' : 'size-[calc(var(--s)-0.5rem)]'} ${button}`}
        >
          <ArrowUpRight className="size-1/2" strokeWidth={1.75} />
        </span>
      </span>
    </>
  );
}

/** Тот же вырез в правом ВЕРХНЕМ углу карточки с обводкой (`/calendar`) ✳ 12.12.2026, просьба владельца продукта: обводка
    огибает кнопку, а не проходит под ней. Родитель — `relative border border-neutral-200 bg-white rounded-tr-none` и
    те же `--notch`, `--s`, `--r`. Части перекрываются на 1 px — обводка нигде не двоится и не рвётся. */
export function TopNotch({ button }: { button: string }) {
  // Внешний угол карточки: внутри дуги прозрачно (виден белый фон или снимок), по дуге — обводка, снаружи — подложка.
  const corner =
    'pointer-events-none absolute size-[var(--r)] bg-[radial-gradient(circle_at_0_100%,transparent_calc(var(--r)-1.5px),var(--color-neutral-200)_calc(var(--r)-1px),var(--color-neutral-200)_calc(var(--r)-0.5px),var(--notch)_var(--r))]';
  return (
    <>
      <span className="absolute -top-px -right-px size-[var(--s)] rounded-bl-[var(--r)] border-b border-l border-neutral-200 bg-[var(--notch)]" aria-hidden>
        <span
          className={`absolute top-0 right-0 flex size-[calc(var(--s)-0.5rem)] items-center justify-center rounded-[calc(var(--r)-0.25rem)] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${button}`}
        >
          <ArrowUpRight className="size-1/2" strokeWidth={1.75} />
        </span>
      </span>
      <span className={`${corner} -top-px right-[calc(var(--s)-2px)]`} aria-hidden />
      <span className={`${corner} top-[calc(var(--s)-2px)] -right-px`} aria-hidden />
    </>
  );
}

/** Стрелка карточки — жёлтый круг в углу, как у календаря и главной. */
function Arrow({ big = false }: { big?: boolean }) {
  return (
    <span
      className={`absolute right-3 bottom-3 flex items-center justify-center rounded-full bg-yellow-400 text-sky-950 transition group-hover:scale-110 ${big ? 'size-14 md:right-6 md:bottom-6 md:size-16' : 'size-10'}`}
      aria-hidden
    >
      <ArrowUpRight className="size-1/2" strokeWidth={2} />
    </span>
  );
}

function When({ iso, className = '' }: { iso: string; className?: string }) {
  return (
    <time dateTime={iso} className={`inline-flex items-center gap-1.5 text-xs text-white/60 ${className}`}>
      <Clock className="size-3.5" aria-hidden />
      {newsDate(iso)}
    </time>
  );
}

export function NewsCardItem({ n }: { n: NewsCard }) {
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className="group flex w-full flex-col gap-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-sky-900">
          <Pic src={n.cover} className="size-full transition-transform duration-500 group-hover:scale-[1.04]" />
          <Arrow />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <p className={`${CONDENSED} m-0 line-clamp-3 text-2xl leading-[1.05] text-white group-hover:text-yellow-400`} data-testid="news-card-title">
            {n.title}
          </p>
          {n.lead && <p className="m-0 line-clamp-3 text-sm leading-relaxed text-white/60">{n.lead}</p>}
          <When iso={n.publishedOn} className="mt-auto pt-1" />
        </div>
      </Link>
    </li>
  );
}

/** Фон шапки ленты и первого экрана главной: тонкая сетка линий, тающая книзу (как у образца). */
export function GridBackdrop() {
  return (
    <span
      className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(var(--color-neutral-100)_1px,transparent_1px),linear-gradient(90deg,var(--color-neutral-100)_1px,transparent_1px)] bg-[size:4.5rem_4.5rem] bg-center [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      aria-hidden
    />
  );
}

/** Крупная новость: обложка во весь блок, дата, заголовок и анонс на шторке, стрелка — жёлтым кругом. */
export function LeadCard({ n, testId = 'news-card', titleTestId = 'news-card-title' }: { n: NewsCard; testId?: string; titleTestId?: string }) {
  return (
    <li className="flex" data-testid={testId}>
      <Link href={`/news/${n.slug}`} className="group relative block aspect-[4/5] w-full sm:aspect-[16/11] lg:aspect-auto lg:min-h-[34rem]">
        <div className="absolute inset-0 isolate overflow-hidden rounded-3xl bg-sky-900 text-white">
          <Pic src={n.cover} className="absolute inset-0 -z-20 size-full transition-transform duration-500 group-hover:scale-[1.03]" icon="size-24" />
          <span className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-sky-950)_94%,transparent)_0%,color-mix(in_srgb,var(--color-sky-950)_50%,transparent)_45%,transparent_75%)]" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-6 pr-24 md:p-10 md:pr-32">
            <When iso={n.publishedOn} className="text-sm text-white/80" />
            <p className={`${CONDENSED} m-0 line-clamp-4 text-3xl leading-[1.02] md:text-5xl`} data-testid={titleTestId}>
              {n.title}
            </p>
            {n.lead && <p className="m-0 line-clamp-2 max-w-2xl text-sm leading-relaxed text-white/75 md:text-base">{n.lead}</p>}
          </div>
          <Arrow big />
        </div>
      </Link>
    </li>
  );
}

/** Новость сбоку от крупной: миниатюра слева, справа заголовок, анонс и дата. */
export function SideCard({ n, testId = 'news-card', titleTestId = 'news-card-title' }: { n: NewsCard; testId?: string; titleTestId?: string }) {
  return (
    <li className="flex" data-testid={testId}>
      <Link href={`/news/${n.slug}`} className="group grid w-full grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-4 rounded-3xl bg-white/[0.06] p-3 transition-colors hover:bg-white/10 sm:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-sky-900 sm:aspect-[4/3]">
          <Pic src={n.cover} className="size-full transition-transform duration-500 group-hover:scale-[1.05]" />
        </div>
        <div className="flex min-w-0 flex-col gap-2 py-1 pr-2">
          <p className={`${CONDENSED} m-0 line-clamp-3 text-xl leading-[1.05] text-white group-hover:text-yellow-400 md:text-2xl`} data-testid={titleTestId}>
            {n.title}
          </p>
          {n.lead && <p className="m-0 line-clamp-3 text-sm leading-relaxed text-white/60 max-sm:hidden">{n.lead}</p>}
          <When iso={n.publishedOn} />
        </div>
      </Link>
    </li>
  );
}
