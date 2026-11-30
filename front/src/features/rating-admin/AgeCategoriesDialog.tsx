'use client';

/* «Возрастные категории» турнира ✳ (30.11.2026, RATING.md 3.10) — правка после
   заведения. Раньше категории задавались только при заведении турнира вручную,
   а у турнира из календаря их не было вовсе.

   Строка — название (необязательно) и диапазон дат рождения «от — до», обе
   границы включительно. «+ Категория» добавляет строку с примером федерации,
   перенесённым на текущий год: 01.01.(год − 17) — сегодня (подстановка наша,
   как у прежнего `TournamentDialog`); крестик убирает. На сервер уходит весь
   список разом; пустой — без возрастных ограничений. Проверки — на сервере
   (те же, что при заведении: обе даты, «от» не позже «до», не больше 12,
   разные подписи), его отказ показывается как есть; экран лишь не даёт
   сохранить строку без дат или с «от» позже «до».

   Кнопка — триггер окна, поэтому живёт внутри `Modal`. HeroUI + Tailwind. */

import { Button, Modal, useOverlayState } from '@heroui/react';
import { CalendarRange, Plus, X } from 'lucide-react';
import { useState } from 'react';

import { setAgeCategories, type ProtocolDetail, type TournamentAgeCategory } from '@/entities/rating';
import { DateInput, TextInput } from '@/shared/kit/app';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { FormError } from './fields';

type Row = { key: number; name: string; bornFrom: string; bornTo: string };

const today = () => new Date().toLocaleDateString('en-CA');
const fresh = (key: number): Row => ({ key, name: '', bornFrom: `${new Date().getFullYear() - 17}-01-01`, bornTo: today() });
const rowOk = (r: Row) => r.bornFrom !== '' && r.bornTo !== '' && r.bornFrom <= r.bornTo;

export function AgeCategoriesDialog({
  tournamentId,
  categories,
  onSaved,
  compact = false,
}: {
  tournamentId: string;
  categories: TournamentAgeCategory[];
  onSaved: (detail: ProtocolDetail) => void;
  /** Строкой в «Параметрах» ✳ (01.12.2026): категории текстом и «Изменить» вместо большой кнопки. */
  compact?: boolean;
}) {
  const state = useOverlayState();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Открыли — строки сохранённого списка. Подпись без названия на сервере — диапазон дат: здесь её нет. */
  const open = (isOpen: boolean) => {
    if (isOpen) {
      setRows(
        categories.map((c, i) => ({
          key: i,
          name: c.name === `${ruDay(c.bornFrom)} — ${ruDay(c.bornTo)}` ? '' : c.name,
          bornFrom: c.bornFrom,
          bornTo: c.bornTo,
        })),
      );
      setError(null);
    }
    state.setOpen(isOpen);
  };

  const set = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const ready = rows.every(rowOk);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const detail = await setAgeCategories(
        tournamentId,
        rows.map((r) => ({ name: r.name.trim(), bornFrom: r.bornFrom, bornTo: r.bornTo })),
      );
      state.close();
      onSaved(detail);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={state.isOpen} onOpenChange={open}>
      {compact ? (
        <span className="flex min-w-0 items-center justify-end gap-2">
          <span className="truncate text-neutral-800" data-testid="age-categories-summary">
            {categories.length ? categories.map((c) => c.name).join(', ') : 'Без ограничений'}
          </span>
          <Button size="sm" variant="ghost" className="shrink-0 rounded-lg" data-testid="age-categories-open">
            Изменить
          </Button>
        </span>
      ) : (
      <Button variant="outline" className="rounded-xl" data-testid="age-categories-open">
        <CalendarRange size={15} /> Возрастные категории
        {categories.length > 0 && (
          <span className="rounded-full bg-brand-100 px-1.5 text-[11px] font-semibold text-brand-700" data-testid="age-categories-count">
            {categories.length}
          </span>
        )}
      </Button>
      )}
      <ModalSheet size="lg" testId="age-categories-dialog">
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Возрастные категории</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-3">
          {rows.length === 0 && <p className="m-0 text-[14px] text-neutral-500">Без возрастных ограничений</p>}
          {rows.map((r) => (
            <div
              key={r.key}
              className={
                'grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-b border-neutral-100 pb-3 [&>*]:min-w-0 ' +
                (rowOk(r) ? '' : '[&_input[type=date]]:border-red-400')
              }
              data-testid="age-category-row"
            >
              <div className="col-span-3 flex flex-col [&>*]:w-full">
                <TextInput label="Название" value={r.name} onChange={(name) => set(r.key, { name })} wide />
              </div>
              <DateInput label="Дата рождения от" value={r.bornFrom} onChange={(bornFrom) => set(r.key, { bornFrom })} />
              <DateInput label="Дата рождения до" value={r.bornTo} onChange={(bornTo) => set(r.key, { bornTo })} />
              <Button
                isIconOnly
                variant="ghost"
                aria-label="Убрать категорию"
                className="rounded-xl"
                onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                data-testid="age-category-remove"
              >
                <X size={16} />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            className="self-start rounded-xl"
            isDisabled={rows.length >= 12}
            onPress={() => setRows((rs) => [...rs, fresh(Math.max(-1, ...rs.map((x) => x.key)) + 1)])}
            data-testid="age-category-add"
          >
            <Plus size={15} /> Категория
          </Button>
          <FormError text={error} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={state.close}>
            Отмена
          </Button>
          <Button variant="primary" className="rounded-xl" isDisabled={busy || !ready} isPending={busy} onPress={() => void save()} data-testid="age-categories-save">
            Сохранить
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}

/** «2009-01-01» → «01.01.2009» — как подпись категории без названия на сервере. */
const ruDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
