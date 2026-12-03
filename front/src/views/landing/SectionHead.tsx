import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { DISPLAY } from './SiteFrame';

/* Заголовок блока главной. Один на все блоки, чтобы они не разъезжались видом.
   ✳ 04.12.2026 — по брендбуку QTT: полужирный Inter строчными, тёмно-синий; переход в раздел — у правого края. */

export function SectionHead({ title, href, link, inverse, testId }: { title: ReactNode; href?: string; link?: string; inverse?: boolean; testId?: string }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className={`${DISPLAY} m-0 text-2xl md:text-[28px] ${inverse ? 'text-white' : 'text-brand-600'}`}>{title}</h2>
      {href && link && (
        <Link
          href={href}
          className={`inline-flex shrink-0 items-center gap-0.5 pb-1 text-sm font-medium ${inverse ? 'text-brand-300 hover:text-white' : 'text-brand-600 hover:text-brand-500'}`}
          data-testid={testId}
        >
          {link} <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
