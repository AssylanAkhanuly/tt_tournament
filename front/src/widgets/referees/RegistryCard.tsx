'use client';

/* «В реестре судей» — карточка строки реестра ✳ (30.11.2026; flows/05 Э5.12 «Кто он», flows/00j Э0.8 «Моя
   карточка в реестре судей»; REFEREES.md). Категория и чем она подтверждена (документ и когда принят), регион
   учёта, с какого дня в реестре. Нет принятого удостоверения — «ждёт подтверждения». Правки нет: карточку
   собирают решения председателя по документам. Одна на председателя (карточка судьи) и самого судью
   («Документы» его кабинета). Белая карточка на серой странице — как блоки профиля. */

import { Chip } from '@heroui/react';
import type { ReactNode } from 'react';

import { day, type RegistryRow } from '@/entities/referee';

function Fact({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-testid={testId}>
      <span className="text-[13px] font-medium text-neutral-500">{label}</span>
      <span className="min-w-0 text-[15px] font-semibold">{children}</span>
    </div>
  );
}

export function RegistryCard({ row, action }: { row: RegistryRow; action?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-neutral-200/80 bg-white p-5" data-testid="registry-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-[15px] font-semibold">В реестре судей</h2>
        {action}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Fact label="Категория" testId="registry-card-category">
          {row.category ? (
            row.category.label
          ) : (
            <Chip size="sm" variant="soft" color="warning">
              ждёт подтверждения
            </Chip>
          )}
        </Fact>
        <Fact label="Подтверждена" testId="registry-card-proof">
          {row.category ? (
            <span className="block leading-tight">
              <span className="block truncate">{row.category.documentTitle}</span>
              <span className="block text-[12.5px] font-normal text-neutral-500">принято {day(row.category.since)}</span>
            </span>
          ) : (
            '—'
          )}
        </Fact>
        <Fact label="Регион учёта" testId="registry-card-region">
          {row.region || '—'}
        </Fact>
        <Fact label="В реестре с" testId="registry-card-since">
          {day(row.since)}
        </Fact>
      </div>
    </section>
  );
}
