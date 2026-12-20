/* Данные регистрации строками ✳ (20.12.2026) — одни у спортсмена и у технического специалиста, и сам документ. */

import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';

import { SEX_LABEL, type Registration } from '@/entities/access';

export const dmy = (iso: string) => new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('ru-RU');

export function Fact({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-neutral-100 py-2 text-[14px]">
      <span className="text-neutral-500">{label}</span>
      <span className="min-w-0 text-right break-words" data-testid={testId}>
        {children}
      </span>
    </div>
  );
}

export function RegistrationFacts({ r }: { r: Registration }) {
  return (
    <>
      <Fact label="ФИО" testId="registration-name">{r.name}</Fact>
      <Fact label="Дата рождения" testId="registration-birth">{dmy(r.birthDate)}</Fact>
      <Fact label="Пол">{SEX_LABEL[r.sex]}</Fact>
      <Fact label="Регион" testId="registration-region">{r.region}</Fact>
    </>
  );
}

/** Снимок — на месте, щелчок открывает его целиком; PDF — ссылкой. */
export function IdentityDocument({ r }: { r: Registration }) {
  return (
    <a href={r.fileUrl} target="_blank" rel="noreferrer" className="block min-w-0 text-brand-700 no-underline hover:underline" data-testid="registration-file">
      {r.filePdf ? (
        <span className="flex items-center gap-2 rounded-xl bg-neutral-100 px-4 py-4 text-[14px] font-medium">
          <FileText size={18} /> Документ, PDF
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- закрытое хранилище, ручка с проверкой прав
        <img src={r.fileUrl} alt="Документ" className="max-h-80 w-full rounded-xl bg-neutral-100 object-contain" />
      )}
    </a>
  );
}
