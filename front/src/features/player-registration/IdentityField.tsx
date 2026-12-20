'use client';

/* Документ ✳ (20.12.2026): один файл — снимок или PDF. Выбранный снимок виден сразу: размытый лучше заметить до отправки.
   ✳ 21.12.2026 (просьба владельца продукта): поле — площадка «перетащите или выберите», рядом, пока файла нет, — обе стороны
   удостоверения личности РК (`IdCardSample`). Свидетельство о рождении по-прежнему принимается (ACCESS.md). */

import { Label } from '@heroui/react';
import { FileText, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { FieldError } from '@/shared/ui/FieldError';

import { IdCardSample } from './IdCardSample';

export function IdentityField({ file, onPick, error, current }: {
  file: File | null;
  onPick: (f: File) => void;
  error?: string;
  /** Уже отправленный документ — при исправлении. */
  current?: { url: string; pdf: boolean };
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const preview = useMemo(() => (file?.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const shown = preview ?? (!file && current && !current.pdf ? current.url : null);
  return (
    <>
    <div className="flex flex-col gap-2">
      <Label>Удостоверение личности</Label>
      <input
        ref={input}
        type="file"
        // Без `image/*`: тогда iPhone сам отдаёт снимок HEIC как JPEG.
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        aria-label="Файл документа"
        data-testid="identity-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onPick(f);
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onPick(f);
        }}
        className={
          'flex w-full flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-4 py-5 text-center outline-offset-2 outline-(--accent) transition-colors focus-visible:outline-2 ' +
          (over ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_8%,white)]' : error ? 'border-red-400 bg-white' : 'border-neutral-300 bg-white hover:border-(--accent)')
        }
        data-testid="identity-pick"
      >
        <span className="flex w-full items-center justify-center">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- снимок с устройства или из закрытого хранилища
            <img src={shown} alt="Документ" className="max-h-40 w-full rounded-xl bg-neutral-100 object-contain" data-testid="identity-preview" />
          ) : file || current ? (
            <span className="flex min-w-0 items-center gap-2 rounded-xl bg-neutral-100 px-3 py-3 text-[13px]" data-testid="identity-name">
              <FileText size={16} className="shrink-0" />
              <span className="truncate">{file?.name ?? 'Документ.pdf'}</span>
            </span>
          ) : (
            <IdCardSample />
          )}
        </span>
        <span className="flex flex-col items-center gap-1.5">
          <span className="flex items-center gap-2 text-[15px] font-semibold text-sky-950">
            <Upload size={17} className="text-(--accent)" />
{file || current ? 'Заменить файл' : 'Перетащите или выберите файл'}
          </span>
          <span className="text-[12.5px] text-neutral-500">PDF, JPG, PNG · до 4 МБ</span>
        </span>
      </button>
    </div>
    <FieldError text={error} testId="error-identity" />
    </>
  );
}
