'use client';

/* «Контакты» и «Обращения» кабинета администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»,
   «ссылки на социальные сети»; SITE.md; сервер — `server/site/settings.ts`, `feedback.ts`).

   - Контакты (`/dashboard/site/contacts`) — одна форма: адрес, телефоны (строка на номер), почта, точка на карте
     (широта и долгота), ссылки на соцсети. «Сохранить» пишет всё разом; что изменилось — в журнал действий.
     Пустое поле — на сайте этой строки нет.
   - Обращения (`/dashboard/site/feedback`) — письма с формы сайта, новые первыми: кто, как связаться, текст, когда;
     «Обработано» / «Вернуть в новые». Отбор — «Новые», «Обработанные», «Все». */

import { Button, Chip, Input, Label, TextArea, TextField } from '@heroui/react';
import { Mail, Phone } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  fetchFeedback,
  fetchSettings,
  saveSettings,
  setFeedbackHandled,
  SiteRequestError,
  SOCIAL_LABEL,
  type FeedbackItem,
  type SiteSettings,
  type SiteSocial,
} from '@/entities/site-federation';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { TableTools } from '@/shared/ui/TableTools';

import { AdminShell } from './AdminShell';
import { Loading } from '@/shared/ui/Loading';

// ── Контакты ─────────────────────────────────────────────────────────

type Form = { address: string; phones: string; email: string; lat: string; lng: string; history: string } & SiteSocial;

const formOf = (s: SiteSettings): Form => ({
  address: s.contacts.address,
  phones: s.contacts.phones.join('\n'),
  email: s.contacts.email,
  lat: s.contacts.lat === null ? '' : String(s.contacts.lat),
  lng: s.contacts.lng === null ? '' : String(s.contacts.lng),
  history: s.history,
  ...s.social,
});

export function AdminContactsView() {
  const settings = useLoad(fetchSettings, 'settings');
  if (!settings.data) {
    return (
      <AdminShell active="Контакты">
        {settings.error ? <p className="m-0 p-6 text-[14px] text-neutral-500">{'Контакты не загрузились: ' + settings.error}</p> : <Loading />}
      </AdminShell>
    );
  }
  return <ContactsForm initial={settings.data} />;
}

function Field({ k, label, form, set, errors, placeholder, multiline, rows = 3 }: {
  k: keyof Form;
  label: string;
  form: Form;
  set: (k: keyof Form, v: string) => void;
  errors: Record<string, string>;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
}) {
  const error = errors[`contacts.${k}`] ?? errors[`social.${k}`] ?? errors[k];
  return (
    <TextField value={form[k]} onChange={(v) => set(k, v)} isInvalid={!!error}>
      <Label>{label}</Label>
      {multiline ? (
        <TextArea className="rounded-xl" rows={rows} placeholder={placeholder} data-testid={'contacts-field-' + k} />
      ) : (
        <Input className="rounded-xl" placeholder={placeholder} data-testid={'contacts-field-' + k} />
      )}
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </TextField>
  );
}

function ContactsForm({ initial }: { initial: SiteSettings }) {
  const [saved, setSaved] = useState<Form>(() => formOf(initial));
  const [form, setForm] = useState<Form>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== saved[k]);
  const set = (k: keyof Form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDone(false);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await saveSettings({
        contacts: { address: form.address, phones: form.phones.split('\n').map((p) => p.trim()).filter(Boolean), email: form.email, lat: form.lat, lng: form.lng },
        social: { facebook: form.facebook, instagram: form.instagram, youtube: form.youtube, telegram: form.telegram, tiktok: form.tiktok },
        history: form.history,
      });
      const f = formOf(next);
      setSaved(f);
      setForm(f);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof SiteRequestError) setErrors(e.fields);
    } finally {
      setBusy(false);
    }
  }

  const p = { form, set, errors };
  return (
    <AdminShell active="Контакты">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6" data-testid="contacts-editor">
        <section className="flex flex-col gap-4">
          <Field k="address" label="Адрес" {...p} />
          <Field k="phones" label="Телефоны" placeholder="+7 (7172) 00 00 00" multiline {...p} />
          <Field k="email" label="Почта" placeholder="office@ttfrk.kz" {...p} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field k="lat" label="Широта" placeholder="51.1" {...p} />
            <Field k="lng" label="Долгота" placeholder="71.4" {...p} />
          </div>
        </section>
        <section className="flex flex-col gap-4">
          <h2 className="m-0 text-[15px] font-semibold">История федерации</h2>
          <Field k="history" label="Текст" placeholder="Абзацы — через пустую строку. ## Раздел, ### 1952 — Событие, 1. Пункт списка" multiline rows={10} {...p} />
        </section>
        <section className="flex flex-col gap-4">
          <h2 className="m-0 text-[15px] font-semibold">Социальные сети</h2>
          {(Object.keys(SOCIAL_LABEL) as (keyof SiteSocial)[]).map((k) => (
            <Field key={k} k={k} label={SOCIAL_LABEL[k]} placeholder="https://" {...p} />
          ))}
        </section>
        {error && (
          <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="contacts-error">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4">
          {done && !dirty && (
            <span className="text-[13px] text-green-700" role="status" data-testid="contacts-saved">
              Сохранено
            </span>
          )}
          <Button size="sm" variant="tertiary" className="rounded-xl" isDisabled={busy || !dirty} onPress={() => setForm(saved)}>
            Отменить
          </Button>
          <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy || !dirty} onPress={() => void save()} data-testid="contacts-save">
            Сохранить
          </Button>
        </div>
      </div>
    </AdminShell>
  );
}

// ── Обращения ────────────────────────────────────────────────────────

const PAGE_SIZE = 20;
const STATES: [string, 'new' | 'handled' | null][] = [
  ['Новые', 'new'],
  ['Обработанные', 'handled'],
  ['Все', null],
];

const when = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' });

export function AdminFeedbackView() {
  const narrow = useNarrow();
  const [state, setState] = useState(STATES[0][0]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const query = useMemo(() => ({ state: STATES.find(([l]) => l === state)?.[1] ?? null, page: page + 1, pageSize: PAGE_SIZE }), [state, page]);
  const list = useLoad(() => fetchFeedback(query), JSON.stringify(query));

  async function toggle(f: FeedbackItem) {
    setBusy(f.id);
    try {
      await setFeedbackHandled(f.id, !f.handledAt);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const message = (f: FeedbackItem) => (
    <span className="flex min-w-0 flex-col gap-1 py-1 leading-snug">
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="font-medium" data-testid="feedback-name">{f.name}</span>
        <span className="text-[12px] text-neutral-500">{when(f.createdAt)}</span>
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px]">
        {f.email && (
          <a href={'mailto:' + f.email} className="inline-flex items-center gap-1 text-brand-600 hover:underline">
            <Mail size={13} /> {f.email}
          </a>
        )}
        {f.phone && (
          <a href={'tel:' + f.phone.replace(/[^\d+]/g, '')} className="inline-flex items-center gap-1 text-brand-600 hover:underline">
            <Phone size={13} /> {f.phone}
          </a>
        )}
      </span>
      <span className="text-[13px] break-words whitespace-pre-line text-neutral-800" data-testid="feedback-message">{f.message}</span>
      {f.handledAt && <span className="text-[12px] text-neutral-500">Обработано {when(f.handledAt)}{f.handledBy ? ' · ' + f.handledBy : ''}</span>}
    </span>
  );

  const action = (f: FeedbackItem) => (
    <Button size="sm" variant={f.handledAt ? 'outline' : 'primary'} className="w-32 rounded-xl" isDisabled={busy === f.id} onPress={() => void toggle(f)} data-testid="feedback-toggle">
      {f.handledAt ? 'В новые' : 'Обработано'}
    </Button>
  );

  const columns: DataColumn<FeedbackItem>[] = [
    { id: 'message', label: 'Обращение', rowHeader: true, render: message },
    ...(narrow ? [] : [{ id: 'state', label: 'Состояние', className: 'w-36', render: (f: FeedbackItem) => (
      <Chip size="sm" variant="soft" color={f.handledAt ? 'default' : 'warning'}>{f.handledAt ? 'Обработано' : 'Новое'}</Chip>
    ) }]),
    { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
  ];

  return (
    <AdminShell active="Обращения" bleed>
      <DataTable
        ariaLabel="Обращения"
        testId="feedback"
        rows={list.data?.results ?? []}
        columns={columns}
        fixed={narrow}
        getId={(f) => f.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Обращения не загрузились: ' + list.error : null}
        empty={query.state === 'new' ? 'Новых обращений нет' : 'Обращений нет'}
        filters={
          <TableTools
            place="filters"
            groups={[{ label: 'Состояние', items: STATES.map(([l]) => l), active: state, onPick: (v) => { setState(v); setPage(0); } }]}
          />
        }
        rowProps={(f) => ({ 'data-testid': 'feedback-row', 'data-handled': String(!!f.handledAt) })}
        server={{ query: '', onQuery: () => {}, sort: null, onSort: () => {}, page, pages: Math.ceil((list.data?.count ?? 0) / PAGE_SIZE), onPage: setPage }}
      />
    </AdminShell>
  );
}
