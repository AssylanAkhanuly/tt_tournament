/* «История / О нас» ✳ (24.12.2026, структура сайта федерации от 19.12.2026). Текст — абзацами через пустую строку, как его
   ввёл администратор (`site_setting` «history»); разметки нет — вставить чужой HTML на страницу нельзя. Пусто —
   «История готовится»: писать историю за федерацию нельзя. */

import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { PageHero } from './PageHero';
import { SiteFrame } from './SiteFrame';

export function HistoryView({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <SiteFrame testId="site-history">
      <PageHero title="История" />
      <div className={`${INNER} pt-9 md:pt-14`}>
        {paragraphs.length ? (
          <article className="flex max-w-[46rem] flex-col gap-5 text-[1.125rem] leading-[1.6] text-sky-950 md:text-[1.25rem]" data-testid="history-text">
            {paragraphs.map((p, i) => <p key={i} className="m-0 whitespace-pre-line">{p}</p>)}
          </article>
        ) : (
          <p className={EMPTY} data-testid="history-empty">История готовится</p>
        )}
      </div>
    </SiteFrame>
  );
}
