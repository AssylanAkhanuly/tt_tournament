'use client';

/* Рейтинг в карточке судьи ✳ (07.12.2026; TZ.md §7.2 — «судья должен видеть, откуда у него баллы»; flows/05 Э5.12,
   flows/00j Э0.8; REFEREES.md «Рейтинг судей»). Место, R и слагаемые S1…S4 за год плитками, отметка зачёта и журнал
   начислений: каждая строка — за что, как посчитано (статус турнира, должность, коэффициенты) и сколько. Одна на
   председателя (карточка судьи), самого судью и других судей (рейтинг открыт судьям). */

import { Chip, Spinner } from '@heroui/react';

import { pointsText, RatingLinesTable, useRefereeRatingCard } from '@/entities/referee';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';

function Tile({ label, value, strong, testId }: { label: string; value: string; strong?: boolean; testId: string }) {
  return (
    <div className={'flex min-w-0 flex-col gap-1 rounded-xl border px-4 py-3 ' + (strong ? 'border-brand-200 bg-brand-50' : 'border-neutral-200 bg-white')} data-testid={testId}>
      <span className="truncate text-[12px] text-neutral-500">{label}</span>
      <span className="text-[24px] leading-none font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export function RefereeRatingPanel({ id, year, years, onYear, person = false }: {
  id: string;
  year: number;
  years: number[];
  onYear: (year: number) => void;
  /** Показать, чья карточка (фото, имя, регион, категория) — где над панелью нет профиля судьи. */
  person?: boolean;
}) {
  const card = useRefereeRatingCard(id, year);
  const c = card.data;
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white" data-testid="referee-rating-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          {person && c ? (
            <span className="flex min-w-0 items-center gap-3" data-testid="referee-rating-person">
              <PersonAvatar name={c.name} src={c.avatar} id={c.id} size="md" />
              <span className="block min-w-0 leading-tight">
                <span className="block truncate text-[16px] font-semibold">{c.name}</span>
                <span className="block truncate text-[13px] text-neutral-500">{[c.region, c.category].filter(Boolean).join(' · ') || '—'}</span>
              </span>
            </span>
          ) : (
            <h2 className="m-0 text-[15px] font-semibold">Рейтинг судьи</h2>
          )}
          {c && (
            <Chip size="sm" variant="soft" color={c.counted ? 'success' : 'default'} data-testid="referee-rating-counted">
              {c.counted ? 'в зачёте' : 'не в зачёте'}
            </Chip>
          )}
        </div>
        <Picker
          label="Год"
          value={String(year)}
          options={years.map((y) => ({ id: String(y), label: String(y) }))}
          onChange={(v) => onYear(Number(v))}
          className="w-28"
          testId="referee-rating-card-year"
        />
      </div>
      {card.error ? (
        <p className="m-0 px-5 pb-5 text-[13px] text-red-600">{card.error}</p>
      ) : !c ? (
        <Spinner className="m-6 self-center" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 px-5 pb-4 sm:grid-cols-3 xl:grid-cols-6">
            <Tile label="Место" value={c.place === null ? '—' : String(c.place)} testId="referee-rating-card-place" />
            <Tile label="R" value={pointsText(c.total)} strong testId="referee-rating-card-total" />
            <Tile label="S1 · судейство" value={pointsText(c.s1)} testId="referee-rating-card-s1" />
            <Tile label="S2 · категория" value={pointsText(c.s2)} testId="referee-rating-card-s2" />
            <Tile label="S3 · квалификация" value={pointsText(c.s3)} testId="referee-rating-card-s3" />
            <Tile label="S4 · иное" value={pointsText(c.s4)} testId="referee-rating-card-s4" />
          </div>
          <div className="border-t border-neutral-200">
            <RatingLinesTable lines={c.lines} />
          </div>
        </>
      )}
    </section>
  );
}
