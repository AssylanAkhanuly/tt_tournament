'use client';

/* Переход между разрядами турнира ✳ (30.12.2026, ENGINE.md «Несколько разрядов в одном турнире»): у каждого разряда своя
   страница по тому же адресу, меняется только id. Раздел остаётся открытым. Разряд один — переключателя нет, кроме тех, кто разряды правит (`onAdd`): у них последним пунктом «Добавить разряд».

   Вид — кнопка со снимком и списком, а не вторая полоса таблеток (решения владельца продукта: «вторые вкладки путают»,
   «в левый верхний угол, со снимком»); в угол шапки её ставит `WithEvents` (`widgets/tournament-board`). На телефоне список — панелью снизу, как все меню. */

import { Dropdown, Label, Separator } from '@heroui/react';
import { ChevronDown, Plus } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { eventLabel, eventParts, type EventKind } from '@/shared/lib/events';
import { useNarrow } from '@/shared/kit/app';
import { MenuSheet } from '@/shared/ui/MenuSheet';
import { T } from '@/shared/i18n/Site';

import { eventThumb } from './EventPicker';

type Switchable = { id: string; events: (EventKind & { id: string })[] };

// `md` — вровень с полосой вкладок кабинета; `lg` — сайт.
const SIZE = {
  md: { box: 'h-11 gap-2 pr-3 pl-1', photo: 'size-9', name: 'text-[13px]', sex: 'text-[11px]', chevron: 16 },
  lg: { box: 'h-16 gap-3 pr-5 pl-1.5', photo: 'size-13', name: 'text-[1.125rem]', sex: 'text-[0.9375rem]', chevron: 20 },
};

const Photo = ({ e, className }: { e: EventKind; className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={eventThumb(e)} alt="" className={'shrink-0 rounded-full object-cover ' + className} />
);

const ADD = 'add';
const AddIcon = ({ className }: { className: string }) => (
  <span className={'grid shrink-0 place-items-center rounded-full bg-neutral-100 text-qtt-teal ' + className}><Plus size={18} /></span>
);

export function EventSwitch({ t, size = 'md', onAdd }: { t: Switchable | null | undefined; size?: keyof typeof SIZE; onAdd?: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  const now = t?.events.find((e) => e.id === t.id);
  if (!t || !now || (t.events.length < 2 && !onAdd)) return null;

  const go = (id: string) => {
    if (id !== t.id) router.replace(path.replace(t.id, id));
  };
  const look = SIZE[size];
  const [name, sex] = eventParts(now);
  const trigger =
    'flex w-fit max-w-full cursor-pointer items-center rounded-full bg-white text-left text-sky-950 shadow-xs ring-1 ring-shell-line outline-offset-2 outline-qtt-teal focus-visible:outline-2 data-[pressed=true]:!transform-none ' + look.box;
  const face = (
    <>
      <Photo e={now} className={look.photo} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={'truncate font-semibold ' + look.name}><T>{name}</T></span>
        {sex && <span className={'block truncate text-neutral-600 first-letter:uppercase ' + look.sex}><T>{sex}</T></span>}
      </span>
      <ChevronDown size={look.chevron} className="ml-1 shrink-0" />
    </>
  );

  if (narrow)
    return (
      <>
        <button type="button" className={trigger} aria-label={'Разряд: ' + eventLabel(now)} aria-haspopup="menu" onClick={() => setOpen(true)} data-testid="event-switch">
          {face}
        </button>
        <MenuSheet
          isOpen={open}
          onOpenChange={setOpen}
          title="Разряд"
          fill
          sections={[
            { items: t.events.map((e) => ({ id: e.id, label: eventLabel(e), icon: <Photo e={e} className="size-10" />, selected: e.id === t.id, testId: 'event-switch-item', onAction: () => go(e.id) })) },
            ...(onAdd ? [{ items: [{ id: ADD, label: 'Добавить разряд', icon: <AddIcon className="size-10" />, testId: 'event-add', onAction: onAdd }] }] : []),
          ]}
        />
      </>
    );

  return (
    <Dropdown>
      <Dropdown.Trigger className={trigger} aria-label={'Разряд: ' + eventLabel(now)} data-testid="event-switch">
        {face}
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom start" className="rounded-2xl">
        <Dropdown.Menu aria-label="Разряд" selectionMode="single" selectedKeys={[t.id]} onAction={(key) => (key === ADD ? onAdd?.() : go(String(key)))}>
          {t.events.map((e) => (
            <Dropdown.Item key={e.id} id={e.id} textValue={eventLabel(e)} className={'rounded-xl pl-2 ' + (e.id === t.id ? 'bg-shell-active' : '')} data-testid="event-switch-item">
              <Photo e={e} className="size-9" />
              <Label>{eventLabel(e)}</Label>
            </Dropdown.Item>
          ))}
          {onAdd && <Separator />}
          {onAdd && (
            <Dropdown.Item id={ADD} textValue="Добавить разряд" className="rounded-xl pl-2" data-testid="event-add">
              <AddIcon className="size-9" />
              <Label>Добавить разряд</Label>
            </Dropdown.Item>
          )}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
