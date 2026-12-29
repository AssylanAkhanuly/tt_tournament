'use client';

/* Сезоны ЕЛНТ ✳ (30.12.2026, решение владельца продукта: без отдельного списка, как отбор «Все сезоны» прежней системы):
   «Сезоны и туры» сразу открывает последний открытый, а в первый раз — текущий сезон (`SeasonsBoard`), другой — блоком в ряду над
   разделом (`SeasonStrip`). */

import { Button, Input, Label, Spinner, TextField } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { createSeason, fetchSeasons, registrationLabel, useLoad, type Season } from '@/entities/league';
import { FormDialog } from '@/shared/ui/FormDialog';

/** Текущий: туры которого идут сейчас, иначе последний незавершённый, иначе просто последний. */
function currentSeason(list: Season[], today = new Date()): Season | undefined {
  const open = list.filter((s) => !s.closed);
  const day = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  return open.find((s) => s.startsOn && s.endsOn && s.startsOn <= day && day <= s.endsOn) ?? open[0] ?? list[0];
}

/** Последний открытый сезон — в этом браузере: «Сезоны и туры» возвращает к нему, а не к идущему ✳ 30.12.2026 (только что
 *  заведённый сезон иначе терялся в отборе). Хранилище может быть закрыто — тогда просто текущий. */
const LAST = 'league-season';
const lastOpened = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
const remember = (id: string) => { try { localStorage.setItem(LAST, id); } catch { /* без памяти */ } };

/** Только название ✳ 30.12.2026 (просьба владельца продукта): год и регистрация — в «Настройках» сезона. */
export function NewSeasonDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  return (
    <FormDialog
      title="Новый сезон"
      submit="Завести"
      testId="season-new"
      ready={!!name.trim()}
      onClose={onClose}
      onSubmit={async () => onCreated((await createSeason(name.trim())).id)}
    >
      <TextField isRequired value={name} onChange={setName} autoFocus>
        <Label>Название</Label>
        <Input className="rounded-xl" data-testid="season-new-name" />
      </TextField>
    </FormDialog>
  );
}

function NewSeasonButton({ onCreated }: { onCreated: (id: string) => void }) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <Button size="sm" variant="tertiary" className="rounded-xl" onPress={() => setCreating(true)} data-testid="season-new-open">
        <Plus size={16} /> Новый сезон
      </Button>
      {creating && <NewSeasonDialog onClose={() => setCreating(false)} onCreated={onCreated} />}
    </>
  );
}

/** Сезоны — блоками в ряд ✳ (30.12.2026, просьба владельца продукта; полдня стояли пунктом «Фильтров»): блок открывает сезон.
 *  Не помещаются — ряд прокручивается, открытый всегда на виду. */
export function SeasonStrip({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  // Другой сезон — перечитать: заведённый только что должен быть в ряду.
  const list = useLoad(fetchSeasons, id).data;
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => remember(id), [id]);
  useEffect(() => {
    // Фигурные скобки обязательны: новый Chrome возвращает отсюда обещание, а React принял бы его за уборку.
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [id, list]);
  // Одноимённые сезоны различает номер — в порядке создания.
  const label = (s: Season) => {
    const same = (list ?? []).filter((o) => o.name === s.name);
    return same.length > 1 ? `${s.name} (${same.length - same.indexOf(s)})` : s.name;
  };
  return (
    <nav aria-label="Сезоны" className="-m-1 flex min-h-[4.25rem] min-w-0 flex-1 gap-2 overflow-x-auto p-1 [scrollbar-width:none]" data-testid="season-strip">
      {list?.map((s) => (
        <button
          key={s.id}
          ref={s.id === id ? current : undefined}
          type="button"
          aria-current={s.id === id || undefined}
          onClick={() => s.id !== id && onOpen(s.id)}
          className={
            'flex w-52 shrink-0 cursor-pointer flex-col justify-center rounded-2xl border px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--color-brand-600)/40 max-md:w-44 ' +
            (s.id === id ? 'border-(--color-brand-600) bg-(--color-brand-600) text-white' : 'border-neutral-200 bg-white hover:border-neutral-400')
          }
          data-testid="season-block"
        >
          <span className="w-full truncate text-[15px] font-semibold">{label(s)}</span>
          <span className={'w-full truncate text-[12px] ' + (s.id === id ? 'text-white/80' : 'text-neutral-600')}>{s.closed ? 'Завершён' : registrationLabel(s)}</span>
        </button>
      ))}
    </nav>
  );
}

/** «Сезоны и туры»: сразу текущий сезон; ни одного нет — завести. */
export function SeasonsBoard({ canEdit, onOpen }: { canEdit: boolean; onOpen: (id: string) => void }) {
  const list = useLoad(fetchSeasons, 'league-seasons');
  const current = list.data && (list.data.find((s) => s.id === lastOpened()) ?? currentSeason(list.data))?.id;
  useEffect(() => {
    if (current) onOpen(current);
  }, [current, onOpen]);
  if (list.error) return <p className="p-6 text-[13px] text-red-600">{list.error}</p>;
  if (!list.data || current) return <Spinner className="m-auto self-center" />;
  return (
    <div className="m-auto flex flex-col items-center gap-4" data-testid="league-seasons">
      <p className="m-0 text-[14px] text-neutral-600">Сезонов нет</p>
      {canEdit && <NewSeasonButton onCreated={onOpen} />}
    </div>
  );
}
