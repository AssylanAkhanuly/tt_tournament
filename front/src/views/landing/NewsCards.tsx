import { ArrowUpRight, Clock } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { Pic } from './shot';
import { HEADING } from './SiteFrame';

/* Карточки новостей ✳ (11.12.2026, образец — «Inkbyte — News Portal Website», dribbble.com/shots/25970635;
   SITE.md «Новости»). Обложка со скруглёнными углами, правый нижний угол вырезан, в вырезе — квадратная кнопка
   со стрелкой. Вырез — квадрат цвета подложки (`--notch`) со скруглённым левым верхним углом и два «обратных»
   уголка из радиального градиента, чтобы край обложки огибал кнопку. Одна разметка на ленту `/news`, «Ещё новости»
   под новостью, первый экран главной и «В центре внимания» ✳ (11.12.2026, просьба владельца продукта: «главная —
   как новости»). */

type Tone = 'light' | 'dark';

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

const NOTCH_TONE: Record<Tone, string> = {
  light: '[--notch:var(--color-white)]',
  dark: '[--notch:var(--color-brand-950)]',
};

export function NewsCardItem({ n, tone = 'light' }: { n: NewsCard; tone?: Tone }) {
  const dark = tone === 'dark';
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className="group flex w-full flex-col gap-4">
        <div className={`relative aspect-[4/3] ${NOTCH_TONE[tone]} [--r:1rem] [--s:3.75rem]`}>
          <div className="absolute inset-0 overflow-hidden rounded-2xl">
            <Pic src={n.cover} className="size-full transition-transform duration-500 group-hover:scale-[1.04]" />
          </div>
          <Notch button={dark ? 'bg-white text-brand-950' : 'bg-neutral-900 text-white'} />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <p
            className={`m-0 line-clamp-3 text-lg leading-snug font-semibold tracking-tight ${dark ? 'text-white group-hover:text-brand-300' : 'text-neutral-900 group-hover:text-brand-600'}`}
            data-testid="news-card-title"
          >
            {n.title}
          </p>
          {n.lead && <p className={`m-0 line-clamp-3 text-sm leading-relaxed ${dark ? 'text-white/55' : 'text-neutral-500'}`}>{n.lead}</p>}
          <time dateTime={n.publishedOn} className={`mt-auto inline-flex items-center gap-1.5 pt-1 text-xs ${dark ? 'text-white/60' : 'text-neutral-500'}`}>
            <Clock className="size-3.5" aria-hidden />
            {newsDate(n.publishedOn)}
          </time>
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

/** Крупная новость: обложка во весь блок, дата, заголовок и анонс на шторке, в вырезе — коралловая кнопка. */
export function LeadCard({ n, testId = 'news-card', titleTestId = 'news-card-title' }: { n: NewsCard; testId?: string; titleTestId?: string }) {
  return (
    <li className="flex" data-testid={testId}>
      <Link
        href={`/news/${n.slug}`}
        className="group relative block aspect-[4/5] w-full [--notch:var(--color-white)] [--r:1.5rem] [--s:5rem] sm:aspect-[16/11] md:[--s:6.5rem] lg:aspect-auto lg:min-h-[34rem]"
      >
        <div className="absolute inset-0 isolate overflow-hidden rounded-3xl bg-brand-950 text-white">
          <Pic src={n.cover} className="absolute inset-0 -z-20 size-full transition-transform duration-500 group-hover:scale-[1.03]" icon="size-24" />
          <span className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_92%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_45%,transparent)_45%,transparent_75%)]" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-6 pr-[calc(var(--s)+0.5rem)] md:p-10 md:pr-[calc(var(--s)+1rem)]">
            <time dateTime={n.publishedOn} className="inline-flex items-center gap-1.5 text-sm text-white/80">
              <Clock className="size-4" aria-hidden />
              {newsDate(n.publishedOn)}
            </time>
            <p className={`${HEADING} m-0 line-clamp-4`} data-testid={titleTestId}>
              {n.title}
            </p>
            {n.lead && <p className="m-0 line-clamp-2 max-w-2xl text-sm leading-relaxed text-white/75 md:text-base">{n.lead}</p>}
          </div>
        </div>
        <Notch button="bg-qtt-coral text-white shadow-[0_0_0_5px_color-mix(in_srgb,var(--color-qtt-coral)_22%,transparent)]" />
      </Link>
    </li>
  );
}

/** Новость сбоку от крупной: миниатюра с вырезом слева, справа заголовок, анонс и дата. */
export function SideCard({ n, testId = 'news-card', titleTestId = 'news-card-title' }: { n: NewsCard; testId?: string; titleTestId?: string }) {
  return (
    <li className="flex" data-testid={testId}>
      <Link href={`/news/${n.slug}`} className="group grid w-full grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-4 sm:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
        <div className="relative aspect-square [--notch:var(--color-white)] [--r:0.875rem] [--s:2.75rem] sm:aspect-[4/3] sm:[--s:3.5rem]">
          <div className="absolute inset-0 overflow-hidden rounded-2xl">
            <Pic src={n.cover} className="size-full transition-transform duration-500 group-hover:scale-[1.05]" />
          </div>
          <Notch button="bg-neutral-900 text-white" />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="m-0 line-clamp-3 text-base leading-snug font-semibold tracking-tight text-neutral-900 group-hover:text-brand-600 md:text-lg" data-testid={titleTestId}>
            {n.title}
          </p>
          {n.lead && <p className="m-0 line-clamp-3 hidden text-sm leading-relaxed text-neutral-500 sm:block">{n.lead}</p>}
          <time dateTime={n.publishedOn} className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
            <Clock className="size-3.5" aria-hidden />
            {newsDate(n.publishedOn)}
          </time>
        </div>
      </Link>
    </li>
  );
}
