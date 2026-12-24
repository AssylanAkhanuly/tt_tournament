'use client';

/* Кнопка отбора страниц сайта ✳ (03.12.2026; ✳ 20.12.2026 — новый вид). Отбор живёт в адресе, считает его сервер. */

import { Popover } from '@heroui/react';
import type { ReactNode } from 'react';

import { PILL, PILL_OFF, PILL_ON } from './SiteFrame';

/** Кнопка отбора с окошком (`/calendar`, `/documents`): внутри — чипы-ссылки (`FilterChips`), отбор считает сервер. */
export function FilterPopover({ label, on, testId, children }: { label: string; on: boolean; testId: string; children: ReactNode }) {
  return (
    <Popover>
      <Popover.Trigger className={`${PILL} h-14 cursor-pointer px-6 ${on ? PILL_ON : PILL_OFF}`} data-testid={testId} data-active={String(on)}>
        {label}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" className={`max-h-[min(34rem,70dvh)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[24px] bg-white text-sky-950`}>
        <Popover.Dialog className="flex flex-col gap-6 p-6" aria-label={label} data-testid={testId + '-panel'}>
          {children}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
