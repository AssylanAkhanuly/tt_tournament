/* Заголовок блока главной ✳ 20.12.2026. Лента со стрелками снята ✳ 27.12.2026 вместе с блоком «Сборная». */

import type { ReactNode } from 'react';

import { H2, H2_SIZE } from './courtStyles';
import { T } from '@/shared/i18n/Site';

/** Заголовок блока: название и ссылки справа. */
export function Head({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-7 flex items-center justify-between gap-4 md:mb-10">
      <h2 className={`${H2} ${H2_SIZE}`}><T>{title}</T></h2>
      <span className="flex gap-1.5">{children}</span>
    </div>
  );
}
