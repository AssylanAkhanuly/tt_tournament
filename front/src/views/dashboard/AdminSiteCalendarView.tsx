'use client';

/* «Календарь сайта» администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» §9 «Админ-панель», «Раздел
   соревнования»; SITE.md «Соревнования, календарь, результаты, сборные»; сервер — `src/server/site/events.ts`).

   - «События» (`/dashboard/site/calendar`) — старты и сборы вне платформы: таблица (название, даты и место,
     категория, состояние, «Опубликовать» / «Снять»), «+ Событие» и строка открывают окно правки: название, даты,
     место, регион или страна, категория, ссылка, описание; «Удалить» — с подтверждением.
   - «Турниры» (`?view=tournaments`) — турниры платформы с категорией сайта: выбор в строке, «Авто» — категория по
     названию (её подсказка — в самом пункте «Авто (…)»). */

import { AlertDialog, Button, Chip, Input, Label, Modal, TextArea, TextField } from '@heroui/react';
import { Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import {
  createSiteEvent, deleteSiteEvent, fetchSiteEvents, fetchTournamentCategories, setSiteEventPublished, setTournamentCategory, SiteCalendarError,
  updateSiteEvent, type SiteEvent, type SiteEventFields, type TournamentCategoryRow,
} from '@/entities/site-calendar';
import { SITE_CATEGORIES, SITE_CATEGORY_LABEL, type SiteCategory } from '@/server/site/calendarModel';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { DateInput } from '@/shared/ui/DateInput';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

import { AdminShell } from './AdminShell';

const ddmm = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');
const dates = (a: string | null, b: string | null) => (a ? (b && b !== a ? `${ddmm(a)} – ${ddmm(b)}` : ddmm(a)) : 'Дата уточняется');
const CATEGORY_OPTIONS = SITE_CATEGORIES.map((c) => ({ id: c, label: SITE_CATEGORY_LABEL[c] }));

function StateChip({ on }: { on: boolean }) {
  return (
    <Chip size="sm" variant="soft" color={on ? 'success' : 'warning'} data-testid="site-event-state">
      {on ? 'Опубликовано' : 'Черновик'}
    </Chip>
  );
}

export function AdminSiteCalendarView() {
  const view = useSearchParams().get('view') === 'tournaments' ? 'tournaments' : 'events';
  return (
    <AdminShell
      active="Календарь сайта"
      bleed
      sub={[
        { label: 'События', href: '/dashboard/site/calendar', active: view === 'events' },
        { label: 'Турниры', href: '/dashboard/site/calendar?view=tournaments', active: view === 'tournaments' },
      ]}
    >
      {view === 'events' ? <EventsTable /> : <TournamentsTable />}
    </AdminShell>
  );
}

// ── События ──────────────────────────────────────────────────────────

function EventsTable() {
  const narrow = useNarrow();
  const list = useLoad(fetchSiteEvents, 'events');
  const [editing, setEditing] = useState<SiteEvent | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(e: SiteEvent) {
    setBusy(e.id);
    try {
      await setSiteEventPublished(e.id, !e.isPublished);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const title = (e: SiteEvent) => (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium" data-testid="site-event-title">{e.title}</span>
      <span className="block truncate text-[12px] text-neutral-500">{[dates(e.startsOn, e.endsOn), e.place, e.region].filter(Boolean).join(' · ')}</span>
    </span>
  );
  const action = (e: SiteEvent) => (
    <Button size="sm" variant={e.isPublished ? 'outline' : 'primary'} className="w-32 rounded-xl" isDisabled={busy === e.id} onPress={() => void toggle(e)} data-testid="site-event-toggle">
      {e.isPublished ? 'Снять' : 'Опубликовать'}
    </Button>
  );
  const columns: DataColumn<SiteEvent>[] = narrow
    ? [
        { id: 'title', label: 'Событие', rowHeader: true, render: (e) => <span className="flex min-w-0 flex-col gap-1.5">{title(e)}<StateChip on={e.isPublished} /></span> },
        { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
      ]
    : [
        { id: 'title', label: 'Событие', rowHeader: true, render: title },
        { id: 'category', label: 'Категория', className: 'w-40', render: (e) => SITE_CATEGORY_LABEL[e.category] },
        { id: 'state', label: 'Состояние', className: 'w-36', render: (e) => <StateChip on={e.isPublished} /> },
        { id: 'action', label: '', align: 'right', className: 'w-40', render: action },
      ];

  return (
    <>
      <DataTable
        ariaLabel="События календаря сайта"
        testId="site-events"
        rows={list.data ?? []}
        columns={columns}
        fixed={narrow}
        getId={(e) => e.id}
        loading={!list.data && !list.error}
        error={list.error ? 'События не загрузились: ' + list.error : null}
        empty="Событий нет"
        search={{ placeholder: 'Название', text: (e) => `${e.title} ${e.place} ${e.region}`, testId: 'site-events-search' }}
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => setEditing('new')} data-testid="site-event-create">
            <Plus size={15} /> Событие
          </Button>
        }
        onRowAction={(e) => setEditing(e)}
        rowProps={(e) => ({ 'data-testid': 'site-event-row', 'data-published': String(e.isPublished) })}
      />
      {editing && (
        <EventDialog
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => list.reload()}
        />
      )}
    </>
  );
}

const EMPTY: SiteEventFields = { title: '', startsOn: '', endsOn: null, place: '', region: '', category: 'international', url: '', description: '' };
const fieldsOf = (e: SiteEvent): SiteEventFields => ({
  title: e.title, startsOn: e.startsOn, endsOn: e.endsOn, place: e.place, region: e.region, category: e.category, url: e.url, description: e.description,
});

function Field({ label, value, onChange, error, testId, placeholder }: { label: string; value: string; onChange: (v: string) => void; error?: string; testId: string; placeholder?: string }) {
  return (
    <TextField value={value} onChange={onChange} isInvalid={!!error}>
      <Label>{label}</Label>
      <Input className="rounded-xl" placeholder={placeholder} data-testid={testId} />
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </TextField>
  );
}

function EventDialog({ initial, onClose, onSaved }: { initial: SiteEvent | null; onClose: () => void; onSaved: () => void }) {
  const [item, setItem] = useState(initial);
  const [form, setForm] = useState<SiteEventFields>(initial ? fieldsOf(initial) : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof SiteEventFields>(k: K) => (v: SiteEventFields[K]) => setForm((f) => ({ ...f, [k]: v }));
  const saved = item ? fieldsOf(item) : null;
  const changed = (Object.keys(form) as (keyof SiteEventFields)[]).filter((k) => !saved || form[k] !== saved[k]);

  async function run(work: () => Promise<SiteEvent | null>, close = false) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setItem(next);
      onSaved();
      if (close) onClose();
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof SiteCalendarError) setErrors(e.fields);
    } finally {
      setBusy(false);
    }
  }

  const persist = async () => {
    if (!item) return createSiteEvent(form);
    return changed.length ? updateSiteEvent(item.id, Object.fromEntries(changed.map((k) => [k, form[k]]))) : item;
  };

  return (
    <>
      <ModalSheet isOpen size="lg" onOpenChange={(open) => !open && onClose()} testId="site-event-dialog">
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading>{item ? item.title : 'Новое событие'}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          {item && <StateChip on={item.isPublished} />}
          <Field label="Название" value={form.title} onChange={set('title')} error={errors.title} testId="site-event-field-title" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <DateInput label="Начало" value={form.startsOn || null} onChange={(v) => set('startsOn')(v ?? '')} testId="site-event-field-start" />
              {errors.starts_on && <span className="text-[12px] text-red-600">{errors.starts_on}</span>}
            </div>
            <div className="flex flex-col gap-1">
              <DateInput label="Окончание" value={form.endsOn} onChange={(v) => set('endsOn')(v)} testId="site-event-field-end" />
              {errors.ends_on && <span className="text-[12px] text-red-600">{errors.ends_on}</span>}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Место" value={form.place} onChange={set('place')} error={errors.place} testId="site-event-field-place" />
            <Field label="Регион или страна" value={form.region} onChange={set('region')} error={errors.region} testId="site-event-field-region" />
          </div>
          <Picker label="Категория" showLabel value={form.category} options={CATEGORY_OPTIONS} onChange={(v) => set('category')(v as SiteCategory)} testId="site-event-field-category" />
          <Field label="Ссылка" value={form.url} onChange={set('url')} error={errors.url} testId="site-event-field-url" placeholder="https://" />
          <TextField value={form.description} onChange={set('description')}>
            <Label>Описание</Label>
            <TextArea className="rounded-xl" rows={4} data-testid="site-event-field-description" />
          </TextField>
          {error && (
            <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="site-event-error">
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer className="flex flex-wrap gap-2">
          {item && (
            <Button variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="site-event-delete">
              <Trash2 size={15} /> Удалить
            </Button>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-xl" isDisabled={busy || (!!item && !changed.length)} onPress={() => void run(persist, true)} data-testid="site-event-save">
              Сохранить
            </Button>
            {item?.isPublished ? (
              <Button variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void run(async () => setSiteEventPublished((await persist()).id, false), true)} data-testid="site-event-unpublish">
                Снять с публикации
              </Button>
            ) : (
              <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(async () => setSiteEventPublished((await persist()).id, true), true)} data-testid="site-event-publish">
                Опубликовать
              </Button>
            )}
          </span>
        </Modal.Footer>
      </ModalSheet>
      <AlertSheet isOpen={confirm} onOpenChange={(open) => !open && setConfirm(false)} testId="site-event-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить событие?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{item?.title}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button
            variant="danger"
            className="rounded-xl"
            onPress={() => {
              setConfirm(false);
              if (item) void run(async () => { await deleteSiteEvent(item.id); return null; }, true);
            }}
            data-testid="site-event-confirm-submit"
          >
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}

// ── Турниры ──────────────────────────────────────────────────────────

const STATUS: Record<string, string> = { open: 'Открыт', in_progress: 'Идёт', finished: 'Завершён', cancelled: 'Отменён' };

function TournamentsTable() {
  const narrow = useNarrow();
  const list = useLoad(fetchTournamentCategories, 'categories');
  const [error, setError] = useState<string | null>(null);

  async function pick(t: TournamentCategoryRow, value: string) {
    setError(null);
    try {
      await setTournamentCategory(t.id, value === 'auto' ? null : (value as SiteCategory));
      list.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const picker = (t: TournamentCategoryRow) => (
    <Picker
      label={'Категория сайта: ' + t.name}
      value={t.category ?? 'auto'}
      options={[{ id: 'auto', label: `Авто (${SITE_CATEGORY_LABEL[t.inferred]})` }, ...CATEGORY_OPTIONS]}
      onChange={(v) => void pick(t, v)}
      className="w-52 min-w-0"
      testId="tournament-category-picker"
    />
  );
  const name = (t: TournamentCategoryRow) => (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium">{t.name}</span>
      <span className="block truncate text-[12px] text-neutral-500">{[dates(t.startsOn, t.endsOn), STATUS[t.status], t.published ? null : 'черновик'].filter(Boolean).join(' · ')}</span>
    </span>
  );
  const columns: DataColumn<TournamentCategoryRow>[] = narrow
    ? [
        { id: 'name', label: 'Турнир', rowHeader: true, render: (t) => <span className="flex min-w-0 flex-col gap-2">{name(t)}{picker(t)}</span> },
      ]
    : [
        { id: 'name', label: 'Турнир', rowHeader: true, render: name },
        { id: 'category', label: 'Категория сайта', className: 'w-60', render: picker },
      ];

  return (
    <DataTable
      ariaLabel="Категории турниров на сайте"
      testId="tournament-categories"
      rows={list.data ?? []}
      columns={columns}
      fixed={narrow}
      getId={(t) => t.id}
      loading={!list.data && !list.error}
      error={error ?? (list.error ? 'Турниры не загрузились: ' + list.error : null)}
      empty="Турниров нет"
      search={{ placeholder: 'Название турнира', text: (t) => t.name, testId: 'tournament-categories-search' }}
      rowProps={(t) => ({ 'data-testid': 'tournament-category-row', 'data-tournament': t.id, 'data-category': t.category ?? 'auto' })}
    />
  );
}
