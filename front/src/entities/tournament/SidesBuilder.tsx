'use client';

/* Сбор пар и команд ✳ (30.12.2026, ADMISSION.md «Пары и команды»): поиск и список людей (`PeopleList`), у команды — название;
   собранные стороны — строками сверху. Последнюю собирать отдельной кнопкой не нужно: она уходит вместе с остальными
   (`sidesOf`). Один у «Добавить» федерации, заявки тренера и заявки спортсмена (`me` — он в стороне всегда). */

import { Button, Input, Label, SearchField, Spinner, TextField } from '@heroui/react';
import { Plus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { SIDE_SIZE, type Discipline } from '@/shared/lib/side';
import { PeopleList, type ListedPerson } from '@/shared/ui/PeopleList';
import { PeopleStack } from '@/shared/ui/PeopleStack';

export type SideDraft = { title: string; athletes: ListedPerson[] };
export type SidesState = { done: SideDraft[]; draft: SideDraft };
export const NO_SIDES: SidesState = { done: [], draft: { title: '', athletes: [] } };

const size = (d: Discipline, me: boolean) => ({ min: SIDE_SIZE[d].min - (me ? 1 : 0), max: SIDE_SIZE[d].max - (me ? 1 : 0) });
const complete = (d: Discipline, s: SideDraft, me = false) => s.athletes.length >= size(d, me).min && (d !== 'team' || s.title.trim() !== '');
const started = (s: SideDraft) => s.athletes.length > 0 || s.title.trim() !== '';

/** Что уйдёт в заявку: собранные и последняя; `null` — последняя собрана не до конца или нет ни одной. */
export function sidesOf(d: Discipline, s: SidesState, me = false): SideDraft[] | null {
  if (complete(d, s.draft, me)) return [...s.done, s.draft];
  return started(s.draft) || !s.done.length ? null : s.done;
}

export function SidesBuilder<T extends ListedPerson>({ discipline, value, onChange, find, reloadKey = '', details, extra, me = false, reasons }: {
  discipline: Discipline;
  value: SidesState;
  onChange: (v: SidesState) => void;
  /** Кого можно взять; уже собранных список скрывает сам. */
  find: (q: string) => Promise<T[]>;
  reloadKey?: string;
  details: (p: T) => string;
  extra?: (p: T) => ReactNode;
  /** Заявляет себя: одна сторона, себя в списке нет. */
  me?: boolean;
  /** Отказ по спортсменам: id → причина. */
  reasons?: Map<string, string>;
}) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ list: T[]; error: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      find(q).then((list) => live && setFound({ list, error: null }), (e: Error) => live && setFound({ list: [], error: e.message }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `find` — новая функция на каждый рендер; что искать, говорят `q` и `reloadKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, reloadKey]);

  const { done, draft } = value;
  const set = (d: Partial<SideDraft>) => onChange({ done, draft: { ...draft, ...d } });
  const taken = new Set(done.flatMap((s) => s.athletes.map((a) => a.id)));
  const chosen = new Set(draft.athletes.map((a) => a.id));
  // Отмеченные — всегда в списке, первыми: поиск следующего их не прячет.
  const people = [...(draft.athletes as T[]), ...(found?.list ?? []).filter((p) => !taken.has(p.id) && !chosen.has(p.id))];
  return (
    <div className="flex flex-col gap-3 max-md:min-h-0 max-md:flex-1" data-testid="sides-builder">
      {done.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {done.map((s, i) => {
            const why = s.athletes.map((a) => reasons?.get(a.id)).filter(Boolean).join(' · ');
            return (
              <li key={s.athletes[0].id} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5" data-testid="side-done">
                <PeopleStack people={s.athletes.map((a) => ({ ...a, avatar: a.avatar ?? null }))} />
                <span className="min-w-0 flex-1 text-[13px] leading-snug">
                  {s.title && <span className="block truncate font-semibold">{s.title}</span>}
                  <span className={'block truncate ' + (s.title ? 'text-neutral-600' : 'font-medium')}>{s.athletes.map((a) => a.name).join(', ')}</span>
                  {why && <span className="block text-[12px] text-red-600" data-testid="application-reason">{why}</span>}
                </span>
                <Button isIconOnly size="sm" variant="ghost" aria-label="Убрать" className="rounded-xl" onPress={() => onChange({ draft, done: done.filter((_, j) => j !== i) })} data-testid="side-remove">
                  <X size={15} />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {discipline === 'team' && (
        <TextField value={draft.title} onChange={(title) => set({ title })} maxLength={120} isRequired>
          <Label>Название команды</Label>
          <Input className="rounded-xl" data-testid="side-title" />
        </TextField>
      )}
      <SearchField aria-label="Поиск спортсменов" value={q} onChange={setQ}>
        <SearchField.Group className="rounded-xl">
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Фамилия или имя" data-testid="side-search" />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      <div className="h-64 overflow-y-auto max-md:h-auto max-md:min-h-0 max-md:flex-1">
        {found?.error ? (
          <p className="py-6 text-center text-[13px] text-red-600">{found.error}</p>
        ) : !found ? (
          <Spinner className="mx-auto my-6 block" />
        ) : (
          <PeopleList
            label="Спортсмены"
            people={people}
            selected={chosen}
            full={chosen.size >= size(discipline, me).max}
            // Порядок отметки сохраняется: первый отмеченный — первый в паре.
            onChange={(ids) => set({ athletes: [...draft.athletes.filter((a) => ids.has(a.id)), ...people.filter((p) => ids.has(p.id) && !chosen.has(p.id))] })}
            details={details}
            refused={(p) => !!reasons?.has(p.id)}
            extra={(p) => (
              <>
                {extra?.(p)}
                {reasons?.has(p.id) && <span className="text-[12px] text-red-600" data-testid="application-reason">{reasons.get(p.id)}</span>}
              </>
            )}
            testId="side"
          />
        )}
      </div>
      {!me && (
        <Button
          variant="tertiary"
          className="self-start rounded-xl"
          isDisabled={!complete(discipline, draft)}
          onPress={() => {
            onChange({ done: [...done, draft], draft: NO_SIDES.draft });
            setQ('');
          }}
          data-testid="side-more"
        >
          <Plus size={16} /> {discipline === 'doubles' ? 'Ещё пара' : 'Ещё команда'}
        </Button>
      )}
    </div>
  );
}
