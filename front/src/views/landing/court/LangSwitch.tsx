'use client';

/* Язык сайта ✳ 31.12.2026 (замечание федерации: «каз и англ язык»): в шапке — меню, в меню телефона — строкой. Выбор — на устройстве
   (`shared/i18n/config.ts`), общий с кабинетом спортсмена. */

import { Dropdown } from '@heroui/react';

import { LANGS, setLang, type Lang } from '@/shared/i18n/config';
import { useSiteLang, useSiteText } from '@/shared/i18n/Site';

export function LangMenu({ className }: { className: string }) {
  const now = useSiteLang();
  const tr = useSiteText();
  return (
    <Dropdown>
      <Dropdown.Trigger aria-label={tr('Язык')} className={className} data-testid="site-lang" data-lang={now}>{LANGS.find((l) => l.id === now)!.short}</Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end" offset={10} className="min-w-40 rounded-[1.125rem] bg-white p-2 text-sky-950 shadow-[0_18px_44px_-18px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)]">
        <Dropdown.Menu aria-label={tr('Язык')} className="flex flex-col outline-none" onAction={(k) => setLang(k as Lang)}>
          {LANGS.map((l) => (
            <Dropdown.Item key={l.id} id={l.id} textValue={l.name} className={`flex cursor-pointer items-center rounded-[0.75rem] px-4 py-3 text-[1rem] font-medium outline-none ${l.id === now ? 'bg-sky-950 text-white' : 'data-[focused]:bg-neutral-100 data-[hovered]:bg-neutral-100'}`} data-testid={`site-lang-${l.id}`}>{l.name}</Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

export function LangRow() {
  const now = useSiteLang();
  return (
    <div className="mb-3 grid grid-cols-3" role="group" data-testid="site-menu-lang">
      {LANGS.map((l) => (
        <button key={l.id} type="button" aria-pressed={l.id === now} onClick={() => setLang(l.id)} className={`h-11 cursor-pointer rounded-full border-0 bg-transparent font-[inherit] text-[1rem] font-medium ${l.id === now ? 'text-qtt-teal' : 'text-neutral-600'}`} data-testid={`site-menu-lang-${l.id}`}>{l.name}</button>
      ))}
    </div>
  );
}
