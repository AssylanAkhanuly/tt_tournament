'use client';

/* Выбор людей списком ✳ (29.12.2026, просьба владельца продукта: «как у тренера региона»): фото, имя, строка данных, справа
   галочка; отмечают нескольких. Один у заявки на турнир и у шага «Игроки» заявки команды. Отмеченные, которых увёл поиск,
   остаются отмеченными. `full` — больше не добавить: неотмеченные недоступны. HeroUI + Tailwind. */

import { Description, Label, ListBox } from '@heroui/react';
import type { ReactNode } from 'react';

import { PersonAvatar } from './PersonAvatar';

export type ListedPerson = { id: string; name: string; avatar?: string | null; sex?: string | null };

export function PeopleList<T extends ListedPerson>({ label, people, selected, onChange, details, extra, refused, full = false, testId }: {
  label: string;
  people: T[];
  selected: Set<string>;
  onChange: (ids: Set<string>) => void;
  details: (p: T) => string;
  /** Под строкой данных: взнос, причина отказа. */
  extra?: (p: T) => ReactNode;
  refused?: (p: T) => boolean;
  full?: boolean;
  /** Строка — `<testId>-candidate`, пусто — `<testId>-empty`. */
  testId: string;
}) {
  return (
    <ListBox
      aria-label={label}
      selectionMode="multiple"
      selectedKeys={selected}
      disabledKeys={full ? people.filter((p) => !selected.has(p.id)).map((p) => p.id) : []}
      onSelectionChange={(keys) => onChange(new Set([...(keys as Set<string | number>)].map(String)))}
      renderEmptyState={() => (
        <p className="py-6 text-center text-[13px] text-neutral-500" data-testid={testId + '-empty'}>
          Никого не найдено
        </p>
      )}
    >
      {people.map((p) => (
        <ListBox.Item
          key={p.id}
          id={p.id}
          textValue={p.name}
          className="gap-3 rounded-xl data-[selected=true]:bg-brand-50 data-[selected=true]:text-brand-900"
          data-testid={testId + '-candidate'}
          data-name={p.name}
          data-refused={refused?.(p) || undefined}
        >
          <PersonAvatar name={p.name} src={p.avatar} id={p.id} sex={p.sex} size="md" />
          <div className="flex min-w-0 flex-1 flex-col">
            <Label>{p.name}</Label>
            <Description>{details(p)}</Description>
            {extra?.(p)}
          </div>
          <ListBox.ItemIndicator />
        </ListBox.Item>
      ))}
    </ListBox>
  );
}
