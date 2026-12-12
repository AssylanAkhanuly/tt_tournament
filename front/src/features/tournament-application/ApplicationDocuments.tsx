'use client';

/* Документы к заявке — у каждого спортсмена ✳ (09.12.2026; решение владельца продукта: «к каждому игроку, а не
   пачкой»; TZ «флаги турнира», flows/12 Э12.3, карта ролей r12 k3; ADMISSION.md «Документы к заявке»). Строка на
   спортсмена: его файлы (открыть, убрать — пока можно править) и «Приложить». Один блок на окно заявки; на вкладке
   «Заявка» у тренера и в окне решения врача документы — колонкой и списком у спортсмена (`AthleteFiles`). */

import { Button } from '@heroui/react';
import { FileText, Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { deleteApplicationDocument, uploadApplicationDocument, type ApplicationDocument, type ApplicationDocuments as Docs } from '@/entities/tournament';

/** Файлы одного спортсмена ссылками; `onRemove` — крестик у каждого (только пока заявку правят). */
export function AthleteFiles({ files, onRemove, testId = 'athlete-files' }: { files: ApplicationDocument[]; onRemove?: (d: ApplicationDocument) => void; testId?: string }) {
  if (!files.length) return <span className="text-neutral-400">—</span>;
  return (
    <span className="flex min-w-0 flex-col gap-0.5" data-testid={testId}>
      {files.map((d) => (
        <span key={d.id} className="flex min-w-0 items-center gap-1.5 text-[13px]" data-testid="application-document">
          <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 text-brand-700 hover:underline">
            <FileText size={14} className="shrink-0" /> <span className="truncate">{d.name}</span>
          </a>
          {onRemove && (
            <button
              type="button"
              aria-label={'Убрать ' + d.name}
              className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-red-600"
              onClick={() => onRemove(d)}
              data-testid="application-document-remove"
            >
              <X size={14} />
            </button>
          )}
        </span>
      ))}
    </span>
  );
}

/** Строка спортсмена в окне заявки: имя, его файлы и «Приложить». */
function AthleteRow({ tournamentId, athlete, files, docs, onChanged }: { tournamentId: string; athlete: { id: string; name: string }; files: ApplicationDocument[]; docs: Docs; onChanged: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(job: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await job();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const missing = docs.required && files.length === 0;
  return (
    <li className="flex flex-col gap-1 border-b border-neutral-100 py-2 last:border-b-0" data-testid="application-document-athlete" data-name={athlete.name} data-missing={missing ? 'yes' : 'no'}>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[14px] font-medium">{athlete.name}</span>
        {docs.canUpload && (
          <>
            <input
              ref={picker}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              className="hidden"
              data-testid="application-document-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void run(() => uploadApplicationDocument(tournamentId, athlete.id, f));
              }}
            />
            <Button size="sm" variant="secondary" className="shrink-0 rounded-xl" isDisabled={busy} onPress={() => picker.current?.click()} data-testid="application-document-upload">
              <Paperclip size={14} /> Приложить
            </Button>
          </>
        )}
      </div>
      {files.length > 0 ? (
        <AthleteFiles files={files} onRemove={docs.canUpload ? (d) => void run(() => deleteApplicationDocument(tournamentId, d.id)) : undefined} />
      ) : (
        <span className={'text-[13px] ' + (missing ? 'text-red-600' : 'text-neutral-400')} data-testid="application-documents-empty">
          {missing ? 'Приложите документ' : 'Не приложены'}
        </span>
      )}
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </li>
  );
}

/** Шаг «Документы» окна заявки: строка на каждого выбранного спортсмена (заголовок — в шагах окна). */
export function ApplicationDocuments({ tournamentId, athletes, docs, onChanged }: { tournamentId: string; athletes: { id: string; name: string }[]; docs: Docs; onChanged: () => void }) {
  return (
    <div className="flex flex-col gap-1" data-testid="application-documents" data-required={docs.required ? 'yes' : 'no'}>
      {athletes.length === 0 ? (
        <span className="text-[13px] text-neutral-400">Выберите спортсменов</span>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {athletes.map((a) => (
            <AthleteRow key={a.id} tournamentId={tournamentId} athlete={a} files={docs.documents.filter((d) => d.athlete.id === a.id)} docs={docs} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </div>
  );
}
