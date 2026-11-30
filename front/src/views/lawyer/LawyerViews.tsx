'use client';

/* Кабинет юриста ✳ (30.11.2026, роль 25; flows/25 Э25.4): `/lawyer`, раздел «Шаблоны» — шаблоны документов,
   которые человек скачивает при запросе роли или регистрации: действующая версия, когда и кем загружена,
   «Загрузить новую версию», прежние версии на чтение.

   Чего нет: «Документы на проверке» (Э25.1), карточки документа (Э25.2) и «Сроков» (Э25.3) — люди в системе
   документов пока не прикладывают (запроса роли с документом, документов судьи и врача нет), а перечень и
   судьба истёкших — открытые вопросы 22.7–22.9. ACCESS.md «Чего ещё нет». */

import { FileText } from 'lucide-react';
import { useEffect, useState } from 'react';

import { fetchTemplates, templateFileUrl, type DocumentTemplate } from '@/entities/legal';
import { ROLE_LAWYER } from '@/entities/session';
import { TemplateVersions, UploadTemplateButton } from '@/features/template-upload';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { RoleShell, type RoleNavItem } from '@/views/workspace';

const NAV: RoleNavItem[] = [{ label: 'Шаблоны', href: '/lawyer', icon: <FileText size={16} /> }];

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '');

export function LawyerTemplatesView() {
  const narrow = useNarrow();
  const loaded = useLoad(fetchTemplates, 'all');
  const [list, setList] = useState<DocumentTemplate[] | null>(null);
  useEffect(() => setList(loaded.data), [loaded.data]);

  const columns: DataColumn<DocumentTemplate>[] = [
    {
      id: 'title',
      label: 'Шаблон',
      rowHeader: true,
      sortValue: (t) => t.title,
      render: (t) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">{t.title}</span>
          {narrow && <span className="truncate text-[12px] text-neutral-500">{t.current ? t.current.name : 'не загружен'}</span>}
        </span>
      ),
    },
    ...(narrow
      ? []
      : [
          {
            id: 'current',
            label: 'Действующая версия',
            render: (t: DocumentTemplate) =>
              t.current ? (
                <a href={templateFileUrl(t.current.id)} download className="text-brand-700 underline-offset-2 hover:underline" data-testid="template-current">
                  {t.current.name}
                </a>
              ) : (
                <span className="text-neutral-400" data-testid="template-current">не загружен</span>
              ),
          },
          {
            id: 'uploaded',
            label: 'Загружена',
            sortValue: (t: DocumentTemplate) => t.current?.uploadedAt ?? null,
            render: (t: DocumentTemplate) => <span className="text-neutral-600">{t.current ? [when(t.current.uploadedAt), t.current.uploadedBy].filter(Boolean).join(', ') : '—'}</span>,
          },
          { id: 'versions', label: 'Версий', align: 'right' as const, sortValue: (t: DocumentTemplate) => t.versions.length, render: (t: DocumentTemplate) => t.versions.length },
        ]),
    {
      id: 'actions',
      label: '',
      align: 'right',
      render: (t) => (
        <span className="inline-flex items-center gap-1">
          <TemplateVersions template={t} />
          <UploadTemplateButton template={t} onUploaded={setList} />
        </span>
      ),
    },
  ];

  return (
    <RoleShell kind={ROLE_LAWYER} title="Юрист" nav={NAV} active="Шаблоны" home="/lawyer" bleed>
      <DataTable
        ariaLabel="Шаблоны документов"
        testId="templates"
        rows={list ?? []}
        columns={columns}
        getId={(t) => t.kind}
        loading={!list && !loaded.error}
        error={loaded.error}
        empty="Шаблонов нет"
        rowProps={(t) => ({ 'data-testid': 'template-row', 'data-kind': t.kind })}
      />
    </RoleShell>
  );
}
