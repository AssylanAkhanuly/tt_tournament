'use client';

import type { DataColumn } from '@/shared/ui/DataTable';
import { useNarrow } from '@/shared/kit/app';

/** На телефоне таблица Лиги показывает главное ✳ (29.12.2026): столбцы `ids`, остальное — в карточке строки. */
export function usePhoneColumns<T>(columns: DataColumn<T>[], ids: string[]): DataColumn<T>[] {
  return useNarrow() ? columns.filter((c) => ids.includes(c.id)) : columns;
}
