'use client';

/* Площадка для файла ✳ (29.12.2026): нажать или перетащить; выбранный — снимком или именем, повторное нажатие заменяет. */

import { FileText, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

const TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

export function FileDrop({ label, file, onPick, testId }: { label: string; file: File | null; onPick: (f: File) => void; testId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const preview = useMemo(() => (file?.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const take = (f?: File) => {
    if (f && TYPES.includes(f.type)) onPick(f);
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(',')}
        hidden
        data-testid={testId + '-input'}
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = '';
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
          take(e.dataTransfer.files?.[0]);
        }}
        className={
          'flex min-h-44 w-full flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-5 text-center text-sky-950 outline-offset-2 outline-(--accent) transition-colors focus-visible:outline-2 ' +
          (over || file ? 'border-(--accent) bg-(--accent)/8' : 'border-neutral-300 bg-white hover:border-(--accent)')
        }
        data-testid={testId}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- снимок с устройства
          <img src={preview} alt="" className="max-h-56 max-w-full rounded-xl object-contain" />
        ) : (
          <span aria-hidden className={'grid size-11 place-items-center rounded-xl ' + (file ? 'bg-(--accent) text-white' : 'bg-neutral-100 text-neutral-600')}>
            {file ? <FileText size={20} /> : <Upload size={20} />}
          </span>
        )}
        <span className="max-w-full truncate text-[15px] font-semibold">{file?.name ?? label}</span>
        {!file && <span className="text-[13px] text-neutral-600">PDF, JPG, PNG, WebP до 10 МБ</span>}
      </button>
    </>
  );
}
