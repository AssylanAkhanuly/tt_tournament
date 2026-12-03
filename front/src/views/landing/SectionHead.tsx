import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { DISPLAY } from './SiteFrame';

/* Заголовок блока главной ✳ (03.12.2026, как у ttfrk.kz: «НОВОСТИ  К новостям ›»): название плакатной
   гарнитурой и рядом — переход в раздел. Один на все блоки главной, чтобы они не разъезжались видом. */

export function SectionHead({ title, href, link, inverse, testId }: { title: ReactNode; href?: string; link?: string; inverse?: boolean; testId?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
      <h2 className={`${DISPLAY} m-0 text-3xl font-bold md:text-4xl ${inverse ? 'text-white' : 'text-brand-600'}`}>{title}</h2>
      {href && link && (
        <Link
          href={href}
          className={`inline-flex items-center gap-0.5 text-sm font-semibold tracking-wide uppercase ${inverse ? 'text-brand-300 hover:text-white' : 'text-brand-500 hover:text-brand-600'}`}
          data-testid={testId}
        >
          {link} <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
