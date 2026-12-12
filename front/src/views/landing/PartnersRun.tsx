import type { PartnerCard, PartnerGroup } from '@/server/site/partners';

import { BLOCK, BlockHead, CONTAINER } from './shot';

/* «Партнёры» на главной ✳ (11.12.2026, просьба владельца продукта: «бегущей строкой, как на лендинге Astana 2027» —
   `astana-2027-landing`, `PartnersTiers`). Сверху заголовок и «Все» → `/partners`; генеральный партнёр — крупными
   плитками по центру, остальные категории — подпись коралловым и строка плиток со знаками, бегущая без конца (две
   копии списка, `animate-marquee` из входа Tailwind, как у полосы матчей); ряды идут навстречу друг другу, края
   тают, под курсором строка стоит, при «уменьшить движение» — стоит всегда. Плитка — ссылка на сайт партнёра, если
   она есть; у второй копии ссылки вне фокуса и скрыты от чтецов. Данные — `publishedPartners` (только
   опубликованные, порядок администратора). */

/** Знак на светлой плитке; нет знака — название. */
function Tile({ p, big, hidden }: { p: PartnerCard; big?: boolean; hidden?: boolean }) {
  const box = `flex shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-neutral-200 transition-colors ${
    big ? 'h-24 w-60 px-8 md:h-28 md:w-72' : 'h-16 w-40 px-5 md:h-20 md:w-48'
  }`;
  const inner = p.logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- знак из хранилища
    <img src={p.logo} alt={p.name} loading="lazy" className="max-h-[62%] w-auto max-w-full object-contain" />
  ) : (
    <span className="text-center text-xs font-semibold tracking-wider text-neutral-500 uppercase">{p.name}</span>
  );
  return p.url ? (
    <a href={p.url} target="_blank" rel="noreferrer" className={`${box} hover:ring-brand-300`} title={p.name} tabIndex={hidden ? -1 : undefined} data-testid="landing-partner">
      {inner}
    </a>
  ) : (
    <span className={box} title={p.name} data-testid="landing-partner">
      {inner}
    </span>
  );
}

const Label = ({ children }: { children: string }) => <p className="m-0 text-center text-xs font-semibold tracking-[0.14em] text-qtt-coral uppercase">{children}</p>;

/** Бегущая строка категории: список повторён, пока плиток не станет хотя бы десять (иначе на широком экране
    строка кончалась бы раньше края), и идёт двумя копиями — вторая встаёт на место первой без шва. */
function Run({ group, k }: { group: PartnerGroup; k: number }) {
  const base = group.partners;
  const fill = Array.from({ length: Math.max(1, Math.ceil(10 / base.length)) }, () => base).flat();
  return (
    <div className="flex flex-col gap-4" data-testid="landing-partners-row" data-category={group.category}>
      <Label>{group.label}</Label>
      <div
        className={`marquee group flex overflow-hidden [--gap:0.75rem] [gap:var(--gap)] [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)] ${k % 2 ? '[--duration:56s]' : '[--duration:48s]'}`}
      >
        {[0, 1].map((copy) => (
          <ul
            key={copy}
            aria-hidden={copy > 0 || undefined}
            className={`m-0 flex shrink-0 list-none animate-marquee p-0 [gap:var(--gap)] group-hover:[animation-play-state:paused] motion-reduce:animate-none ${k % 2 ? '[animation-direction:reverse]' : ''}`}
          >
            {fill.map((p, i) => (
              <li key={`${p.id}-${i}`} className="flex">
                <Tile p={p} hidden={copy > 0} />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

export function PartnersRun({ groups }: { groups: PartnerGroup[] }) {
  if (!groups.length) return null;
  const general = groups.find((g) => g.category === 'general');
  const rows = groups.filter((g) => g.category !== 'general');
  return (
    <section className={`${BLOCK} pb-4`} data-testid="landing-partners">
      <div className={CONTAINER}>
        <BlockHead title="Партнёры" href="/partners" link="Все партнёры" testId="landing-partners-all" />
      </div>
      <div className="flex flex-col gap-10">
        {general && (
          <div className={`${CONTAINER} flex flex-col items-center gap-4`}>
            <Label>{general.label}</Label>
            <div className="flex flex-wrap justify-center gap-3">
              {general.partners.map((p) => (
                <Tile key={p.id} p={p} big />
              ))}
            </div>
          </div>
        )}
        {rows.map((g, k) => (
          <Run key={g.category} group={g} k={k} />
        ))}
      </div>
    </section>
  );
}
