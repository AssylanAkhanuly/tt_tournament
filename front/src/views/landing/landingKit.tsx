'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

/* Общие части блоков главной ✳ 20.12.2026: страница песочная, заголовки — Inter тёмно-синим, ссылки — бирюзовым
   брендбука (голубой и оранжевый на песке не читаются). */

/** Шапка блока: заголовок слева, ссылка на раздел справа. */
export function BlockHead({ title, href, label, testId }: { title: string; href?: string; label?: string; testId?: string }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4 md:mb-8">
      <h2 className="m-0 min-w-0 text-[28px] leading-[1.1] font-bold tracking-[-0.035em] text-sky-950 md:text-[40px]">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex h-11 shrink-0 items-center gap-2 text-[15px] font-semibold text-qtt-teal transition-colors hover:text-sky-950 md:text-[17px]" data-testid={testId}>
          {label}
          <ArrowUpRight className="size-5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Метка идущего турнира и эфира — оранжевая, текст тёмно-синий. */
export function LiveTag({ children }: { children: string }) {
  return <span className="inline-flex shrink-0 items-center rounded-full bg-qtt-peach px-3 py-1 text-[13px] leading-none font-bold text-sky-950">{children}</span>;
}
