'use client';

/* Лист рапорта на командирование и история согласования ✳ (19.11.2026, флоу Э11.4; вынесены из
   `ReportsBoard` 30.11.2026 — тот же лист открывает федерация, `FederationReports`). Решают по тому, что
   в листе написано: шапка, текст, поимённый состав (нет состава — так и написано), файл ссылкой на
   ручку с проверкой прав; ниже — кто, что, когда и почему. */

import { Chip } from '@heroui/react';
import { FileText } from 'lucide-react';

import {
  AGE_GROUP_LABEL,
  dmy,
  REPORT_ACTION_LABEL,
  REPORT_STATUS_LABEL,
  reportFileUrl,
  type ReportStatus,
  type TravelReport,
} from '@/entities/national';

const STATUS_COLOR: Record<ReportStatus, 'warning' | 'danger' | 'success' | 'default' | 'accent'> = {
  submitted: 'warning',
  returned: 'danger',
  rejected: 'default',
  approved: 'accent',
  received: 'success',
};

export function ReportStatusChip({ status }: { status: ReportStatus }) {
  return (
    <Chip size="sm" variant="soft" color={STATUS_COLOR[status]} className="whitespace-nowrap" data-testid="report-status" data-status={status}>
      {REPORT_STATUS_LABEL[status]}
    </Chip>
  );
}

/** Время с сервера (UTC) — в местное: «19.11.2026 06:11». */
export const reportWhen = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function ReportSheet({ report: r }: { report: TravelReport }) {
  return (
    <article className="flex flex-col gap-3 border border-neutral-200 bg-shell-page px-6 py-5 text-neutral-900" data-testid="report-sheet">
      <header className="text-right text-[13px] leading-snug">
        <div>Главному тренеру национальной команды</div>
        <div>от {r.author.name}</div>
      </header>
      <h3 className="m-0 text-center text-[15px] font-semibold">Рапорт</h3>
      <p className="m-0 text-[14px]">
        О командировании на «{r.event.title}» ({r.event.city || '—'}, {dmy(r.event.startsOn)} — {dmy(r.event.endsOn)}), возрастная группа —{' '}
        {AGE_GROUP_LABEL[r.ageGroup].toLowerCase()}.
      </p>
      {r.text && (
        <p className="m-0 whitespace-pre-line text-[14px]" data-testid="report-text-view">
          {r.text}
        </p>
      )}
      <div>
        <div className="text-[13px] font-semibold">Поимённый состав</div>
        {r.athletes.length ? (
          <ol className="m-0 mt-1 pl-5 text-[14px]" data-testid="report-athletes">
            {r.athletes.map((a) => (
              <li key={a.id}>
                {a.name}
                <span className="text-neutral-500"> · {[a.birthYear, a.region].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 mt-1 text-[13px] text-red-700" data-testid="report-no-athletes">
            Состав не указан
          </p>
        )}
      </div>
      {r.fileName && (
        <a
          href={reportFileUrl(r.id)}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 text-[14px] font-medium text-brand-700 underline"
          data-testid="report-file-link"
        >
          <FileText size={16} /> {r.fileName}
        </a>
      )}
      <footer className="text-right text-[13px] text-neutral-500">{dmy(r.createdAt)}</footer>
    </article>
  );
}

export function ReportHistory({ report: r }: { report: TravelReport }) {
  return (
    <section className="flex flex-col gap-2" data-testid="report-history">
      <h3 className="m-0 text-[13px] font-semibold">История согласования</h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {r.history.map((h, i) => (
          <li key={i} className="border-l-2 border-neutral-200 pl-3 text-[13px]" data-testid="report-history-row" data-action={h.action}>
            <div>
              <span className="font-medium">{REPORT_ACTION_LABEL[h.action]}</span>
              <span className="text-neutral-500">
                {' '}
                · {h.by} · {reportWhen(h.at)}
              </span>
            </div>
            {h.comment && <div className="text-neutral-700">{h.comment}</div>}
          </li>
        ))}
      </ol>
    </section>
  );
}
