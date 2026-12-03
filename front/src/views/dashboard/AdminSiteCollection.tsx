'use client';

/* Списки сайта в кабинете администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» §9: «управлять баннерами»,
   руководство, партнёры; SITE.md «Руководство, партнёры, баннер, контакты, поиск»; сервер —
   `server/site/collection.ts`). Один экран на три списка: что отличается — поля формы, подписи и вид картинки —
   задаёт описание вида (`siteCollections.tsx`). Новый такой же список — новое описание, этот файл не трогается.

   - Список — таблица в порядке показа на сайте: картинка, название и подпись, состояние, «выше / ниже» и
     «Опубликовать / Снять». У партнёров порядок действует внутри категории — строки стоят по категориям.
   - Строка и «Добавить» открывают панель справа (на телефоне — снизу): поля, картинка (JPG, PNG, WebP до 8 МБ),
     «Сохранить», «Опубликовать» / «Снять», «Удалить» с подтверждением. Новая — черновик. */

import { AlertDialog, Button, Chip, Drawer, Input, Label, TextArea, TextField } from '@heroui/react';
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { SiteRequestError, type CollectionApi, type ContentItem } from '@/entities/site-federation';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

import { AdminShell } from './AdminShell';

export type CollectionField = {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'select';
  options?: { id: string; label: string }[];
  rows?: number;
  max?: number;
  placeholder?: string;
};

export type CollectionConfig = {
  api: CollectionApi;
  /** Пункт меню кабинета. */
  active: string;
  /** Префикс `data-testid`: `leader-row`, `leader-editor`… */
  testId: string;
  /** «Карточка», «Партнёр», «Баннер» — кнопка «+ …». */
  noun: string;
  newTitle: string;
  deleteQuestion: string;
  empty: string;
  fields: CollectionField[];
  /** Значения новой строки (категория по умолчанию). */
  defaults?: Record<string, string>;
  title: (item: ContentItem) => string;
  subtitle: (item: ContentItem) => string;
  imageLabel: string;
  /** Вид превью: портрет руководителя, логотип на белом, широкий баннер. */
  imageShape: 'portrait' | 'logo' | 'wide';
  /** Где строка видна на сайте. */
  siteHref: string;
  /** Порядок строк в списке, если он не равен общему (партнёры — по категориям). */
  sortKey?: (item: ContentItem) => number;
};

const THUMB: Record<CollectionConfig['imageShape'], string> = {
  portrait: 'h-12 w-10 object-cover',
  logo: 'h-10 w-16 object-contain bg-white',
  wide: 'h-10 w-20 object-cover',
};
const PREVIEW: Record<CollectionConfig['imageShape'], string> = {
  portrait: 'aspect-[4/5] w-48 object-cover',
  logo: 'h-32 w-full max-w-xs object-contain bg-white p-3 border border-neutral-200',
  wide: 'aspect-[16/7] w-full object-cover',
};

function StateChip({ on, testId }: { on: boolean; testId: string }) {
  return (
    <Chip size="sm" variant="soft" color={on ? 'success' : 'warning'} data-testid={testId + '-state'}>
      {on ? 'Опубликовано' : 'Черновик'}
    </Chip>
  );
}

export function AdminSiteCollectionView({ config }: { config: CollectionConfig }) {
  const { api, testId: t } = config;
  const narrow = useNarrow();
  const list = useLoad(() => api.list(), config.testId);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ContentItem | 'new' | null>(null);

  const rows = useMemo(() => {
    const r = list.data ?? [];
    const key = config.sortKey;
    return key ? [...r].sort((a, b) => key(a) - key(b) || a.order - b.order) : r;
  }, [list.data, config.sortKey]);

  async function act(id: string, work: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await work();
      list.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const thumb = (item: ContentItem) =>
    item.image_url ? (
      // eslint-disable-next-line @next/next/no-img-element -- картинка из хранилища или со старого сайта
      <img src={item.image_url} alt="" className={'shrink-0 ' + THUMB[config.imageShape]} />
    ) : (
      <span className={'shrink-0 bg-neutral-100 ' + THUMB[config.imageShape]} />
    );

  const name = (item: ContentItem) => (
    <span className="flex min-w-0 items-center gap-3">
      {thumb(item)}
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium" data-testid={t + '-title'}>
          {config.title(item)}
        </span>
        <span className="block truncate text-[12px] text-neutral-500">{config.subtitle(item)}</span>
        {narrow && (
          <span className="mt-1.5 block">
            <StateChip on={item.is_published} testId={t} />
          </span>
        )}
      </span>
    </span>
  );

  const actions = (item: ContentItem) => (
    <span className="flex items-center justify-end gap-1">
      <Button isIconOnly size="sm" variant="ghost" aria-label="Выше" isDisabled={busy === item.id} onPress={() => void act(item.id, () => api.move(item.id, -1))} data-testid={t + '-up'}>
        <ArrowUp size={15} />
      </Button>
      <Button isIconOnly size="sm" variant="ghost" aria-label="Ниже" isDisabled={busy === item.id} onPress={() => void act(item.id, () => api.move(item.id, 1))} data-testid={t + '-down'}>
        <ArrowDown size={15} />
      </Button>
      <Button
        size="sm"
        variant={item.is_published ? 'outline' : 'primary'}
        className="w-28 rounded-xl sm:w-32"
        isDisabled={busy === item.id}
        onPress={() => void act(item.id, () => api.publish(item.id, !item.is_published))}
        data-testid={t + '-toggle'}
      >
        {item.is_published ? 'Снять' : 'Опубликовать'}
      </Button>
    </span>
  );

  const columns: DataColumn<ContentItem>[] = narrow
    ? [
        { id: 'name', label: config.noun, rowHeader: true, render: name },
        { id: 'actions', label: '', align: 'right', className: 'w-48', render: actions },
      ]
    : [
        { id: 'name', label: config.noun, rowHeader: true, render: name },
        { id: 'state', label: 'Состояние', className: 'w-40', render: (i) => <StateChip on={i.is_published} testId={t} /> },
        { id: 'actions', label: '', align: 'right', className: 'w-56', render: actions },
      ];

  return (
    <AdminShell active={config.active} bleed>
      {error && (
        <p className="m-0 px-6 pt-3 text-[13px] text-red-600" role="alert" data-testid={t + '-list-error'}>
          {error}
        </p>
      )}
      <DataTable
        ariaLabel={config.active}
        testId={t + 's'}
        rows={rows}
        columns={columns}
        fixed={narrow}
        getId={(i) => i.id}
        pageSize={200}
        loading={!list.data && !list.error}
        error={list.error ? 'Список не загрузился: ' + list.error : null}
        empty={config.empty}
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => setEditing('new')} data-testid={t + '-create'}>
            <Plus size={15} /> {config.noun}
          </Button>
        }
        onRowAction={(i) => setEditing(i)}
        rowProps={(i) => ({ 'data-testid': t + '-row', 'data-title': config.title(i), 'data-published': String(i.is_published) })}
      />
      <Drawer.Backdrop isOpen={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SideContent>
          <SideDialog className="sm:w-[32rem]" data-testid={t + '-editor'}>
            {editing !== null && (
              <Editor
                key={editing === 'new' ? 'new' : editing.id}
                config={config}
                initial={editing === 'new' ? null : editing}
                onChanged={list.reload}
                onClose={() => setEditing(null)}
              />
            )}
          </SideDialog>
        </SideContent>
      </Drawer.Backdrop>
    </AdminShell>
  );
}

const valuesOf = (config: CollectionConfig, item: ContentItem | null): Record<string, string> =>
  Object.fromEntries(config.fields.map((f) => [f.key, item ? String(item[f.key] ?? '') : (config.defaults?.[f.key] ?? '')]));

function Editor({ config, initial, onChanged, onClose }: { config: CollectionConfig; initial: ContentItem | null; onChanged: () => void; onClose: () => void }) {
  const { api, testId: t } = config;
  const [item, setItem] = useState<ContentItem | null>(initial);
  const [form, setForm] = useState<Record<string, string>>(() => valuesOf(config, initial));
  const [image, setImage] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const saved = valuesOf(config, item);
  const changed = config.fields.map((f) => f.key).filter((k) => !item || form[k] !== saved[k]);
  const dirty = changed.length > 0 || !!image;
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : (item?.image_url ?? null)), [image, item?.image_url]);

  async function run(work: () => Promise<ContentItem | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setItem(next);
      onChanged();
      return next;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof SiteRequestError) setErrors(e.fields);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      let next = item;
      if (!next) next = await api.create(form);
      else if (changed.length) next = await api.update(next.id, Object.fromEntries(changed.map((k) => [k, form[k]])));
      if (image) next = await api.uploadImage(next.id, image);
      setImage(null);
      return next;
    });

  const publish = (on: boolean) =>
    run(async () => {
      const current = dirty ? await save() : item;
      return current ? api.publish(current.id, on) : null;
    });

  async function remove() {
    if (!item) return;
    setConfirm(false);
    setBusy(true);
    try {
      await api.remove(item.id);
      onChanged();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const removeImage = () => {
    if (image) setImage(null);
    else if (item) void run(() => api.removeImage(item.id));
  };

  return (
    <>
      <Drawer.CloseTrigger aria-label="Закрыть" />
      <Drawer.Header className="border-b border-neutral-200 pb-4">
        <Drawer.Heading className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          <span className="min-w-0 truncate">{item ? config.title(item) : config.newTitle}</span>
          <StateChip on={!!item?.is_published} testId={t + '-editor'} />
        </Drawer.Heading>
      </Drawer.Header>
      <Drawer.Body className="flex flex-col gap-4 pt-5">
        {item?.is_published && (
          <a href={config.siteHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 self-start text-[13px] text-brand-600 hover:underline" data-testid={t + '-open-site'}>
            На сайте <ExternalLink size={13} />
          </a>
        )}
        {config.fields.map((f) =>
          f.kind === 'select' ? (
            <div key={f.key} className="flex flex-col gap-1">
              <Picker
                label={f.label}
                showLabel
                value={form[f.key] || null}
                options={f.options ?? []}
                onChange={(v) => setForm((s) => ({ ...s, [f.key]: v }))}
                testId={`${t}-field-${f.key}`}
              />
              {errors[f.key] && <span className="text-[12px] text-red-600">{errors[f.key]}</span>}
            </div>
          ) : (
            <TextField key={f.key} value={form[f.key]} onChange={(v) => setForm((s) => ({ ...s, [f.key]: v }))} isInvalid={!!errors[f.key]}>
              <Label>{f.label}</Label>
              {f.kind === 'textarea' ? (
                <TextArea className="rounded-xl" rows={f.rows ?? 4} maxLength={f.max} placeholder={f.placeholder} data-testid={`${t}-field-${f.key}`} />
              ) : (
                <Input className="rounded-xl" maxLength={f.max} placeholder={f.placeholder} data-testid={`${t}-field-${f.key}`} />
              )}
              {errors[f.key] && <span className="text-[12px] text-red-600">{errors[f.key]}</span>}
            </TextField>
          ),
        )}
        <div className="flex flex-col gap-2">
          <Label>{config.imageLabel}</Label>
          {preview && (
            <div className="relative self-start">
              {/* eslint-disable-next-line @next/next/no-img-element -- картинка из хранилища, со старого сайта или выбранная */}
              <img src={preview} alt="" className={PREVIEW[config.imageShape]} data-testid={t + '-image'} />
              <Button isIconOnly size="sm" variant="tertiary" aria-label="Убрать изображение" className="absolute top-2 right-2 rounded-full" onPress={removeImage} data-testid={t + '-image-remove'}>
                <X size={14} />
              </Button>
            </div>
          )}
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid={t + '-image-input'}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setImage(f);
              e.target.value = '';
            }}
          />
          <Button size="sm" variant="outline" className="self-start rounded-xl" onPress={() => file.current?.click()} data-testid={t + '-image-pick'}>
            <ImagePlus size={15} /> JPG, PNG или WebP, до 8 МБ
          </Button>
          {errors.image && <span className="text-[12px] text-red-600">{errors.image}</span>}
        </div>
        {error && (
          <p className="m-0 text-[13px] text-red-600" role="alert" data-testid={t + '-error'}>
            {error}
          </p>
        )}
      </Drawer.Body>
      <Drawer.Footer className="flex flex-wrap items-center gap-2">
        {item && (
          <Button size="sm" variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid={t + '-delete'}>
            <Trash2 size={15} /> Удалить
          </Button>
        )}
        <span className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy || (!!item && !dirty)} onPress={() => void save()} data-testid={t + '-save'}>
            Сохранить
          </Button>
          {item?.is_published ? (
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void publish(false)} data-testid={t + '-unpublish'}>
              Снять с публикации
            </Button>
          ) : (
            <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish(true)} data-testid={t + '-publish'}>
              Опубликовать
            </Button>
          )}
        </span>
      </Drawer.Footer>
      <AlertSheet isOpen={confirm} onOpenChange={(open) => !open && setConfirm(false)} testId={t + '-confirm'}>
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>{config.deleteQuestion}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{item ? config.title(item) : ''}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid={t + '-confirm-submit'}>
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}
