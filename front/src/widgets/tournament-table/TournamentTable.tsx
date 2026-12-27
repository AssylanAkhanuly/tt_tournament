'use client';

/* Турниры таблицей ✳ (28.10.2026) — второй вид календаря. Поиск, сортировка и
   страницы — общим компонентом `DataTable` (как у всех таблиц приложения):
   по умолчанию свежие сверху, без даты — в конце; строка открывает турнир.
   Всё на клиенте: турниров единицы десятков, весь список уже пришёл. */

import { Chip } from '@heroui/react';
import type { ReactNode } from 'react';

import {
  CATEGORY_LABEL,
  formatLabel,
  KindBadge,
  awaitsPublication,
  STATUS_LABEL,
  type TournamentStatus,
  type TournamentSummary,
} from '@/entities/tournament';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

const STATUS_COLOR: Record<TournamentStatus, 'accent' | 'success' | 'default' | 'danger'> = {
  open: 'accent',
  in_progress: 'success',
  finished: 'default',
  cancelled: 'danger',
};

const shortDate = (d: Date) => d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

const COLUMNS: DataColumn<TournamentSummary>[] = [
  {
    id: 'name',
    label: 'Турнир',
    rowHeader: true,
    sortValue: (t) => t.name,
    // Ждёт публикации ✳ (30.11.2026) — тому, кто публикует: как метка в календаре.
    render: (t) => (
      <span className="flex items-center gap-2">
        <span className="font-medium">{t.name}</span>
        {awaitsPublication(t) && (
          <Chip size="sm" variant="soft" color="warning" data-testid="tournament-unpublished">
            {t.publication ? 'Изменён' : 'Не опубликован'}
          </Chip>
        )}
      </span>
    ),
  },
  {
    id: 'kind',
    label: 'Вид',
    sortValue: (t) => (t.category ? CATEGORY_LABEL[t.category] : null),
    render: (t) => (t.category ? <KindBadge category={t.category} /> : '—'),
  },
  {
    id: 'date',
    label: 'Дата',
    descFirst: true,
    sortValue: (t) => t.startsAt?.getTime() ?? null,
    render: (t) => (t.startsAt ? shortDate(t.startsAt) : '—'),
  },
  {
    id: 'status',
    label: 'Статус',
    sortValue: (t) => STATUS_LABEL[t.status],
    render: (t) => (
      <Chip size="sm" variant="soft" color={STATUS_COLOR[t.status]}>
        {STATUS_LABEL[t.status]}
      </Chip>
    ),
  },
  { id: 'format', label: 'Формат', sortValue: formatLabel, render: formatLabel },
  { id: 'club', label: 'Клуб', sortValue: (t) => t.clubName, render: (t) => t.clubName ?? '—' },
  {
    id: 'participants',
    // У дивизиона Лиги участники — команды.
    label: 'Участников',
    align: 'right',
    descFirst: true,
    sortValue: (t) => t.participants,
    render: (t) => t.participants,
  },
];

export function TournamentTable({
  tournaments,
  onOpen,
  toolbar,
  badges,
}: {
  tournaments: TournamentSummary[];
  onOpen: (id: string) => void;
  /** Кнопки экрана справа в полосе над таблицей. */
  toolbar?: ReactNode;
  /** Отметки у названия (должности судьи) ✳ 27.12.2026. */
  badges?: (id: string) => string[];
}) {
  const columns = !badges ? COLUMNS : COLUMNS.map((c) => (c.id !== 'name' ? c : {
    ...c,
    render: (t: TournamentSummary) => (
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t.name}</span>
        {badges(t.id).map((b) => (
          <Chip key={b} size="sm" variant="soft" color="success" data-testid="tournament-position">
            {b}
          </Chip>
        ))}
      </span>
    ),
  }));
  return (
    <DataTable
      ariaLabel="Турниры"
      testId="tournament-table"
      rows={tournaments}
      columns={columns}
      getId={(t) => t.id}
      search={{
        placeholder: 'Название, клуб, статус',
        testId: 'tournament-search',
        text: (t) =>
          [t.name, t.clubName ?? '', STATUS_LABEL[t.status], formatLabel(t), t.category ? CATEGORY_LABEL[t.category] : ''].join(' '),
      }}
      actions={toolbar}
      defaultSort={{ column: 'date', direction: 'descending' }}
      onRowAction={(t) => onOpen(t.id)}
      rowProps={() => ({ 'data-testid': 'tournament-table-row' })}
    />
  );
}
