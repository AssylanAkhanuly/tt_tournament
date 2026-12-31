/* «История / О нас» ✳ (24.12.2026, структура сайта федерации от 19.12.2026). ✳ 31.12.2026 — документ федерации «История» (миссия, ценности,
   цели, хронология): разделы — заголовок слева, текст справа, годы — крупно через черту. Текст — из `site_setting` «history» с простой
   разметкой (`shared/lib/historyText.ts`), чужой HTML вставить нельзя. Пусто — «История готовится»: писать историю за федерацию нельзя. */

import { parseHistory, type HistorySection } from '@/shared/lib/historyText';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { PageHero } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

const LINE = 'border-t border-sky-950/15';
const Text = ({ items, className = '' }: { items: string[]; className?: string }) => items.map((p, i) => <p key={i} className={`m-0 whitespace-pre-line ${className}`}>{p}</p>);

function Section({ s }: { s: HistorySection }) {
  const years = s.items.some((i) => i.year);
  return (
    <section className={`grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12 ${s.title ? `${LINE} pt-8 md:pt-10` : ''}`} data-testid="history-section">
      {s.title && <h2 className={`${HEADING} m-0`}>{s.title}</h2>}
      <div className={`flex min-w-0 flex-col gap-6 text-[1.0625rem] leading-[1.6] md:text-[1.125rem] ${s.title ? '' : 'lg:col-span-2'}`}>
        <Text items={s.body} className={s.title ? '' : 'max-w-[60rem] text-[1.25rem] leading-[1.45] tracking-[-0.015em] md:text-[1.625rem]'} />
        {s.list.length > 0 && (
          <ol className="m-0 list-none p-0" data-testid="history-list">
            {s.list.map((l, i) => <li key={i} className={`flex gap-5 py-4 ${i ? LINE : 'pt-0'}`}><span className="w-8 shrink-0 font-semibold text-(--pv-accent) tabular-nums">{i + 1}</span><span>{l}</span></li>)}
          </ol>
        )}
        {s.items.length > 0 && (
          <ul className="m-0 list-none p-0">
            {s.items.map((item, i) => (
              <li key={i} className={`grid gap-x-8 gap-y-2 py-6 ${years ? 'sm:grid-cols-[7.5rem_minmax(0,1fr)]' : 'sm:grid-cols-[13rem_minmax(0,1fr)]'} ${i ? LINE : 'pt-0'}`} data-testid="history-item" data-year={item.year ?? undefined}>
                {years && <span className="text-[2.25rem] leading-none font-medium tracking-[-0.05em] text-(--pv-accent) tabular-nums sm:text-[2.5rem]">{item.year}</span>}
                {years ? (
                  <div className="flex flex-col gap-2"><h3 className="m-0 text-[1.25rem] leading-[1.25] font-semibold tracking-[-0.02em]">{item.title}</h3><Text items={item.body} /></div>
                ) : (
                  <><h3 className="m-0 text-[1.25rem] leading-[1.25] font-semibold tracking-[-0.02em]">{item.title}</h3><div className="flex flex-col gap-2"><Text items={item.body} /></div></>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function HistoryView({ text }: { text: string }) {
  const { tagline, sections } = parseHistory(text);
  return (
    <SiteFrame testId="site-history">
      <PageHero title="История" note={tagline || undefined} />
      <div className={`${INNER} pt-9 md:pt-14`}>
        {sections.length
          ? <article className="flex flex-col gap-12 text-sky-950 md:gap-16" data-testid="history-text">{sections.map((s, i) => <Section key={i} s={s} />)}</article>
          : <p className={EMPTY} data-testid="history-empty"><T>История готовится</T></p>}
      </div>
    </SiteFrame>
  );
}
