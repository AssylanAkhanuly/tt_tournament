'use client';

/* Документ спортсмена ✳ (20.12.2026): один файл — снимок или PDF. До 16 лет удостоверения нет, поэтому подходит и
   свидетельство о рождении. Выбранный снимок виден сразу: размытый лучше заметить до отправки. */

import { Button, Label } from '@heroui/react';
import { FileText, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';

import { FieldError } from '@/shared/ui/FieldError';

export function IdentityField({ file, onPick, error, current }: {
  file: File | null;
  onPick: (f: File) => void;
  error?: string;
  /** Уже отправленный документ — при исправлении. */
  current?: { url: string; pdf: boolean };
}) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file?.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const shown = preview ?? (!file && current && !current.pdf ? current.url : null);
  return (
    <>
    <div className="flex flex-col gap-2">
      <Label>Удостоверение личности или свидетельство о рождении</Label>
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
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element -- снимок с устройства или из закрытого хранилища
        <img src={shown} alt="Документ" className="max-h-56 w-full rounded-xl bg-neutral-100 object-contain" data-testid="identity-preview" />
      ) : (
        (file || current) && (
          <span className="flex min-w-0 items-center gap-2 rounded-xl bg-neutral-100 px-3 py-3 text-[13px]" data-testid="identity-name">
            <FileText size={16} className="shrink-0" />
            <span className="truncate">{file?.name ?? 'Документ.pdf'}</span>
          </span>
        )
      )}
      <Button variant="secondary" className="w-full rounded-xl" onPress={() => input.current?.click()} data-testid="identity-pick">
        <Upload size={15} /> {file || current ? 'Заменить файл' : 'Выбрать файл'}
      </Button>
    </div>
    <FieldError text={error} testId="error-identity" />
    </>
  );
}
