'use client';

/* «Загрузить из Excel» — рейтинг-лист федерации с экрана ✳ (30.11.2026).

   Те же правила, что у команды `import_rating_list` (сервер зовёт одну и ту же
   сверку — `server/rating/listImport.ts`): лист «Квалификационные списки»,
   колонка «Rж» или «Rи», пол по заголовку листа, регион — к закреплённому
   списку, «тот же человек» не заводится второй раз. Два шага: «Проверить»
   шлёт файлы пробно — сервер ничего не пишет и отвечает, кого заведёт и кому
   проставит регион; «Загрузить» шлёт те же файлы по-настоящему. Сменили файлы
   или настройки — проверка сбрасывается: загружается только проверенное.
   Сноса базы (`--wipe`) у экрана нет.

   Форма одна на окно (десктоп) и вид в панели настроек таблицы (телефон).
   HeroUI + Tailwind. */

import { Button, Label, Switch } from '@heroui/react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

import { fio, importRatingList, num2, ruDate, type ListColumn, type ListImportResult } from '@/entities/rating';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { FormError, SelectField } from './fields';

const COLUMNS: [ListColumn, string][] = [
  ['rj', 'Rж'],
  ['ri', 'Rи'],
];
const SEX: Record<string, string> = { m: 'муж.', f: 'жен.' };

type Athlete = ListImportResult['athletes'][number];

// Три колонки — окно узкое: дата рождения и пол (по заголовку листа) — под фамилией.
const PREVIEW: DataColumn<Athlete>[] = [
  {
    id: 'name',
    label: 'Спортсмен',
    rowHeader: true,
    render: (a) => (
      <span className="block min-w-0 leading-tight">
        <span className="block font-medium">{fio(a.name)}</span>
        <span className="block text-[12px] tabular-nums text-neutral-500">
          {[a.birthDate ? ruDate(a.birthDate) : 'дата не указана', SEX[a.sex]].filter(Boolean).join(' · ')}
        </span>
      </span>
    ),
  },
  { id: 'region', label: 'Регион', render: (a) => <span className="text-neutral-600">{a.region || '—'}</span> },
  { id: 'value', label: 'Рейтинг', align: 'right', className: 'w-24', render: (a) => <span className="font-semibold tabular-nums">{num2(a.value)}</span> },
];

const Facts = ({ rows }: { rows: [string, string, string][] }) => (
  <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-neutral-200 bg-neutral-200 sm:grid-cols-4" data-testid="import-facts">
    {rows.map(([label, value, id]) => (
      <div key={id} className="bg-white px-3 py-2.5">
        <dt className="text-[12px] text-neutral-500">{label}</dt>
        <dd className="m-0 text-[20px] font-semibold tabular-nums" data-testid={'import-' + id}>
          {value}
        </dd>
      </div>
    ))}
  </dl>
);

export function ImportListForm({
  onDone,
  foot,
}: {
  /** Загружено — экран перечитывает лист. */
  onDone: (result: ListImportResult) => void;
  /** Что встать слева от главной кнопки (в окне — «Закрыть»). */
  foot?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [column, setColumn] = useState<ListColumn>('rj');
  const [updateRegions, setUpdateRegions] = useState(false);
  const [preview, setPreview] = useState<ListImportResult | null>(null);
  const [done, setDone] = useState<ListImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Любая правка входа сбрасывает проверку: загружается только проверенное. */
  const changed = () => {
    setPreview(null);
    setDone(null);
    setError(null);
  };

  async function run(dryRun: boolean) {
    setBusy(true);
    setError(null);
    try {
      const result = await importRatingList(files, { column, updateRegions, dryRun });
      if (dryRun) setPreview(result);
      else {
        setPreview(null);
        setDone(result);
        onDone(result);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = done ?? preview;
  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="import-form">
      <div className="flex flex-wrap items-end gap-3">
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple
          className="hidden"
          data-testid="import-files"
          onChange={(e) => {
            setFiles([...(e.target.files ?? [])]);
            changed();
          }}
        />
        <Button variant="outline" className="rounded-xl max-md:flex-1" onPress={() => input.current?.click()} data-testid="import-pick">
          <FileSpreadsheet size={16} /> Выбрать файлы
        </Button>
        <div className="w-28 max-md:flex-1">
          <SelectField
            label="Колонка рейтинга"
            value={column}
            options={COLUMNS}
            onChange={(v) => {
              setColumn(v);
              changed();
            }}
          />
        </div>
      </div>
      {files.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-neutral-700" data-testid="import-file-list">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-2 truncate">
              <FileSpreadsheet size={14} className="shrink-0 text-neutral-400" />
              {f.name}
            </li>
          ))}
        </ul>
      )}
      <Switch
        isSelected={updateRegions}
        onChange={(v) => {
          setUpdateRegions(v);
          changed();
        }}
        className="w-full"
        data-testid="import-update-regions"
      >
        <Switch.Content className="w-full justify-between">
          <Label className="text-[14px] font-medium">Проставить регион, где его нет</Label>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>

      {shown && (
        <Facts
          rows={[
            ['Строк в листах', String(shown.rows), 'rows'],
            ['Уже в рейтинге', String(shown.existing), 'existing'],
            [done ? 'Заведено' : 'Будет заведено', String(shown.created), 'created'],
            [done ? 'Регион проставлен' : 'Регион проставится', String(shown.regions.length), 'regions'],
          ]}
        />
      )}
      {preview && preview.athletes.length > 0 && (
        <div className="max-h-[45vh] min-h-0 overflow-auto rounded-xl border border-neutral-200" data-testid="import-preview">
          <DataTable
            ariaLabel="Будут заведены"
            rows={preview.athletes}
            columns={PREVIEW}
            getId={(a) => a.name + '|' + (a.birthDate ?? '')}
            pageSize={50}
            rowProps={(a) => ({ 'data-testid': 'import-row', 'data-player': a.name })}
          />
        </div>
      )}
      {preview && preview.regions.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]" data-testid="import-regions">
          {preview.regions.map((r) => (
            <li key={r.userId}>
              <span className="font-medium">{fio(r.name)}</span> <span className="text-neutral-500">→ {r.region}</span>
            </li>
          ))}
        </ul>
      )}
      <FormError text={error} />

      <div className="flex justify-end gap-2 [&>*]:max-md:flex-1">
        {foot}
        {!preview && !done && (
          <Button variant="primary" className="rounded-xl" isDisabled={busy || !files.length} isPending={busy} onPress={() => void run(true)} data-testid="import-check">
            Проверить
          </Button>
        )}
        {preview && (
          <Button
            variant="primary"
            className="rounded-xl"
            isDisabled={busy || (!preview.created && !preview.regions.length)}
            isPending={busy}
            onPress={() => void run(false)}
            data-testid="import-apply"
          >
            <Upload size={16} /> Загрузить
          </Button>
        )}
      </div>
    </div>
  );
}
