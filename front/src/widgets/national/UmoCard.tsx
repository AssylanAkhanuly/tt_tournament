'use client';

/* Карта состояния УМО (UMO6) ✳ (04.12.2026, NATIONAL.md «Карта состояния»; образец — карты врача сборной, описание —
   docs/refs/umo6-karta-vracha-2026-12-04.md). Вкладка медкарты «Карта состояния»: врач выбирает осмотр и заполняет
   карту — по девяти блокам балл 0…1, состояние и заметку, опору и движение по зонам, «Коротко» и план мероприятий;
   штаб только смотрит. Общий показатель, потери по блокам и счётчики считает сервер (`national/umoCard.ts`), экран
   их только рисует. Здесь — таблица осмотров и страница осмотра; вид «на теле» и правка врача — `UmoBody.tsx`. */

import type { ReactNode } from 'react';

import { dmy, type Umo, type UmoExam } from '@/entities/national';
import { DataTable } from '@/shared/ui/DataTable';

import { examLabel, num, Pill, STATUS, toneOf } from './umoCardKit';
import { UmoBody, UmoBodyEditor, type ExamPerson, type SideTab } from './UmoBody';

/** Осмотры таблицей ✳ (04.12.2026) — то, что открывается в медкарте: строка ведёт на страницу осмотра. */
export function UmoExamsTable({ umo, onOpen, actions }: { umo: Umo; onOpen: (examId: string) => void; actions?: ReactNode }) {
  const rows = umo.exams.map((e, i) => ({ e, i }));
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="umo-card">
      <DataTable
        ariaLabel="Осмотры"
        testId="umo-exams"
        rows={rows}
        getId={(r) => r.e.id}
        actions={actions}
        empty="Осмотров нет"
        defaultSort={{ column: 'date', direction: 'descending' }}
        onRowAction={(r) => onOpen(r.e.id)}
        rowProps={(r) => ({ 'data-testid': 'umo-exam-row', 'data-exam': r.e.id })}
        columns={[
          { id: 'exam', label: 'Осмотр', rowHeader: true, render: (r) => (r.i === 0 ? 'База' : 'Осмотр ' + (r.i + 1)) },
          { id: 'date', label: 'Дата', render: (r) => dmy(r.e.date), sortValue: (r) => r.e.date },
          {
            id: 'total',
            label: 'Показатель',
            align: 'right',
            render: (r) => (
              <span className="font-semibold tabular-nums" data-testid="umo-exam-total">
                {r.e.card?.total == null ? '—' : num(r.e.card.total)}
              </span>
            ),
            sortValue: (r) => r.e.card?.total ?? null,
          },
          {
            id: 'counts',
            label: 'Состояние блоков',
            render: (r) =>
              r.e.card ? (
                <span className="flex flex-wrap gap-1.5">
                  <Pill tone="ok">{r.e.card.counts.ok}</Pill>
                  <Pill tone="watch">{r.e.card.counts.watch}</Pill>
                  <Pill tone="act">{r.e.card.counts.act}</Pill>
                </span>
              ) : (
                <span className="text-neutral-400">Карта не заполнена</span>
              ),
          },
          {
            id: 'heart',
            label: 'Сердце',
            render: (r) => {
              const st = r.e.card?.blocks.heart?.status;
              return st ? <Pill tone={toneOf(st)}>{STATUS[st].label}</Pill> : <span className="text-neutral-400">—</span>;
            },
          },
          { id: 'clearance', label: 'Допуск до', render: (r) => (r.e.card?.clearanceUntil ? dmy(r.e.card.clearanceUntil) : '—'), sortValue: (r) => r.e.card?.clearanceUntil ?? null },
          { id: 'plan', label: 'Мероприятий', align: 'right', render: (r) => (r.e.card ? r.e.card.plan.length : '—') },
        ]}
      />
    </div>
  );
}

export const examTitle = (umo: Umo, exam: UmoExam) => examLabel(umo.exams.indexOf(exam), exam);

/** Страница осмотра: карта разделом `section` или форма врача; «Изменить карту» — врачу. */
export function UmoExamCard({ umo, exam, onSaved, person, side }: { umo: Umo; exam: UmoExam; onSaved: (u: Umo) => void; person?: Omit<ExamPerson, 'heightCm' | 'weightKg'>; side?: SideTab }) {
  const titles = Object.fromEntries(umo.blocks.map((b) => [b.code, b.title]));
  const who = person ? { ...person, heightCm: exam.heightCm, weightKg: Number(String(exam.values.weight ?? '').replace(',', '.')) || null } : undefined;
  // Страница осмотра — один экран «на теле», без вкладок ✳ (06.12.2026: «Опора», «Заключение», «Блоки», «План» и
  // «Потери» повторяли то, что уже есть на теле, — сняты по просьбе владельца продукта).
  return (
    <div className="flex flex-col gap-4 px-6 py-4 [&>*]:shrink-0" data-testid="umo-exam-page">
      {umo.canEdit ? (
        // Врачу — всегда в правке: тот же вид с полями, «Сохранить» внизу активна только после изменения.
        <UmoBodyEditor key={exam.id} exam={exam} titles={titles} sex={umo.sex} person={who} onSaved={onSaved} side={side} />
      ) : exam.card ? (
        <UmoBody card={exam.card} titles={titles} sex={umo.sex} person={who} side={side} />
      ) : (
        <p className="m-0 text-[13px] text-neutral-500" data-testid="umo-card-none">
          Карта осмотра не заполнена
        </p>
      )}
    </div>
  );
}
