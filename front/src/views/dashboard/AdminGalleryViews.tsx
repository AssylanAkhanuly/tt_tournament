'use client';

/* «Галерея» кабинета администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» — «Галерея»; SITE.md «Документы и
   галерея»; сервер — `src/server/site/gallery.ts`). Два вида раздела — подпункты «Альбомы» и «Видео».

   - Альбомы — таблица: обложка, название, под ним дата, число фото, турнир (у перенесённого со старого сайта —
     пометка); состояние; «Опубликовать» / «Снять». Строка открывает редактор альбома.
   - Редактор альбома (`/dashboard/site/gallery/new`, `/dashboard/site/gallery/<id>`): название, дата, описание,
     турнир платформы (только опубликованные, по желанию); фото — добавить несколько сразу (уходят по одному,
     счётчик показывает, сколько ушло), подпись, «можно скачать», обложка, порядок стрелками, удалить.
     Опубликовать можно альбом с фото.
   - Видео — таблица (кадр ролика, название, дата, «трансляция», турнир) и окно: ссылка YouTube любого вида
     (`watch`, `youtu.be`, `shorts`, `live`, `embed`) — кадр ролика появляется сразу, как ссылка разобрана. */

import { AlertDialog, Button, Checkbox, Chip, Input, Label, Modal, TextArea, TextField } from '@heroui/react';
import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Plus, Star, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';

import {
  createAlbum,
  createVideo,
  deleteAlbum,
  deletePhoto,
  deleteVideo,
  fetchAlbum,
  fetchAlbums,
  fetchTournamentPicks,
  fetchVideos,
  MediaRequestError,
  reorderPhotos,
  setAlbumCover,
  setAlbumPublished,
  setVideoPublished,
  updateAlbum,
  updatePhoto,
  updateVideo,
  uploadPhoto,
  type AdminAlbum,
  type AdminAlbumFull,
  type AdminPhoto,
  type AdminVideo,
  type AlbumFields,
  type VideoFields,
} from '@/entities/site-media';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { parseYoutubeId, youtubeThumbUrl, youtubeWatchUrl } from '@/shared/lib/siteMedia';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { DateInput } from '@/shared/ui/DateInput';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

import { StateChip } from './AdminDocumentsViews';
import { AdminShell } from './AdminShell';
import { Loading } from '@/shared/ui/Loading';

const ddmmyyyy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const photosWord = (n: number) => `${n} фото`;

export type GalleryView = 'albums' | 'video';

const sub = (view: GalleryView) => [
  { label: 'Альбомы', href: '/dashboard/site/gallery', active: view === 'albums' },
  { label: 'Видео', href: '/dashboard/site/gallery?view=video', active: view === 'video' },
];

function Thumb({ src, wide }: { src: string | null; wide?: boolean }) {
  return (
    <span className={`block shrink-0 overflow-hidden bg-neutral-100 ${wide ? 'h-10 w-16' : 'size-10'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища, со старого сайта или кадр YouTube */}
      {src && <img src={src} alt="" loading="lazy" className="size-full object-cover" />}
    </span>
  );
}

function ErrorText({ text, testId }: { text?: string; testId?: string }) {
  return text ? (
    <span className="text-[12px] text-red-600" data-testid={testId}>
      {text}
    </span>
  ) : null;
}

/** Выбор опубликованного турнира; «Без турнира» — первым. */
function TournamentField({ value, onChange, testId }: { value: string | null; onChange: (v: string | null) => void; testId: string }) {
  const picks = useLoad(fetchTournamentPicks, 'picks');
  const options = [{ id: '', label: 'Без турнира' }, ...(picks.data ?? []).map((t) => ({ id: t.id, label: t.name }))];
  return <Picker label="Турнир" showLabel search value={value ?? ''} options={options} onChange={(v) => onChange(v || null)} testId={testId} />;
}

// ── Раздел ───────────────────────────────────────────────────────────

export function AdminGalleryView({ view }: { view: GalleryView }) {
  return (
    <AdminShell active="Галерея" bleed sub={sub(view)}>
      {view === 'video' ? <VideosTable /> : <AlbumsTable />}
    </AdminShell>
  );
}

function AlbumsTable() {
  const router = useRouter();
  const narrow = useNarrow();
  const list = useLoad(fetchAlbums, 'albums');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(a: AdminAlbum) {
    setBusy(a.id);
    setError(null);
    try {
      await setAlbumPublished(a.id, !a.isPublished);
      list.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const title = (a: AdminAlbum) => (
    <span className="flex min-w-0 items-center gap-3">
      <Thumb src={a.cover} wide />
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium" data-testid="album-title">
          {a.title}
        </span>
        <span className="block truncate text-[12px] text-neutral-500">
          {[ddmmyyyy(a.eventOn), photosWord(a.photos), a.tournament?.name, a.source === 'ttfrk' ? 'старый сайт' : null].filter(Boolean).join(' · ')}
        </span>
      </span>
    </span>
  );
  const action = (a: AdminAlbum) => (
    <Button size="sm" variant={a.isPublished ? 'outline' : 'primary'} className="w-32 rounded-xl" isDisabled={busy === a.id} onPress={() => void toggle(a)} data-testid="album-toggle">
      {a.isPublished ? 'Снять' : 'Опубликовать'}
    </Button>
  );
  const columns: DataColumn<AdminAlbum>[] = narrow
    ? [
        { id: 'title', label: 'Альбом', rowHeader: true, render: (a) => <span className="flex min-w-0 flex-col gap-1.5">{title(a)}<StateChip on={a.isPublished} /></span> },
        { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
      ]
    : [
        { id: 'title', label: 'Альбом', rowHeader: true, render: title },
        { id: 'state', label: 'Состояние', className: 'w-40', render: (a) => <StateChip on={a.isPublished} /> },
        { id: 'action', label: '', align: 'right', className: 'w-40', render: action },
      ];

  return (
    <>
      {error && (
        <p className="m-0 px-4 pt-3 text-[13px] text-red-600 sm:px-6" role="alert" data-testid="albums-error">
          {error}
        </p>
      )}
      <DataTable
        ariaLabel="Альбомы"
        testId="albums"
        rows={list.data ?? []}
        columns={columns}
        fixed={narrow}
        getId={(a) => a.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Альбомы не загрузились: ' + list.error : null}
        empty="Альбомов нет"
        search={{ placeholder: 'Название', text: (a) => a.title, testId: 'albums-search' }}
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => router.push('/dashboard/site/gallery/new')} data-testid="album-create">
            <Plus size={15} /> Альбом
          </Button>
        }
        onRowAction={(a) => router.push('/dashboard/site/gallery/' + a.id)}
        rowProps={(a) => ({ 'data-testid': 'album-row', 'data-published': String(a.isPublished), 'data-slug': a.slug })}
      />
    </>
  );
}

// ── Редактор альбома ─────────────────────────────────────────────────

export function AdminAlbumEditView({ id }: { id: string | null }) {
  const album = useLoad(() => (id ? fetchAlbum(id) : Promise.resolve(null)), id ?? 'new');
  if (id && !album.data) {
    return (
      <AdminShell active="Галерея">
        {album.error ? <p className="m-0 p-6 text-[14px] text-neutral-500">{'Альбом не загрузился: ' + album.error}</p> : <Loading />}
      </AdminShell>
    );
  }
  return <AlbumEditor initial={album.data} />;
}

const albumFields = (a: AdminAlbumFull): AlbumFields => ({ title: a.title, eventOn: a.eventOn, description: a.description, tournamentId: a.tournament?.id ?? null });

function AlbumEditor({ initial }: { initial: AdminAlbumFull | null }) {
  const router = useRouter();
  const [album, setAlbum] = useState<AdminAlbumFull | null>(initial);
  const [form, setForm] = useState<AlbumFields>(initial ? albumFields(initial) : { title: '', eventOn: today(), description: '', tournamentId: null });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const files = useRef<HTMLInputElement>(null);

  const saved = album ? albumFields(album) : null;
  const changed = (Object.keys(form) as (keyof AlbumFields)[]).filter((k) => !saved || form[k] !== saved[k]);
  const set = <K extends keyof AlbumFields>(k: K) => (v: AlbumFields[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function run(work: () => Promise<AdminAlbumFull | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setAlbum(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof MediaRequestError) setErrors(e.fields);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      let next = album;
      if (!next) {
        next = await createAlbum(form);
        // Адрес — без перехода, как у редактора новости: перечитывание пересоздало бы редактор.
        window.history.replaceState(null, '', '/dashboard/site/gallery/' + next.id);
      } else if (changed.length) next = await updateAlbum(next.id, Object.fromEntries(changed.map((k) => [k, form[k]])));
      return next;
    });

  const publish = (on: boolean) =>
    run(async () => {
      const current = !album || changed.length ? await save() : album;
      return current ? setAlbumPublished(current.id, on) : null;
    });

  /** Выбранные снимки уходят по одному; неудачный не останавливает остальные — ошибка видна после. */
  async function upload(list: File[]) {
    if (!album || !list.length) return;
    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: list.length });
    const failed: string[] = [];
    for (const [i, f] of list.entries()) {
      try {
        await uploadPhoto(album.id, f);
      } catch (e) {
        failed.push(`${f.name}: ${(e as Error).message}`);
      }
      setProgress({ done: i + 1, total: list.length });
    }
    setAlbum(await fetchAlbum(album.id));
    setProgress(null);
    setBusy(false);
    if (failed.length) setError(failed.join('; '));
  }

  const move = (photo: AdminPhoto, by: -1 | 1) => {
    if (!album) return;
    const ids = album.items.map((p) => p.id);
    const i = ids.indexOf(photo.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(() => reorderPhotos(album.id, ids));
  };

  async function remove() {
    if (!album) return;
    setConfirm(false);
    setBusy(true);
    try {
      await deleteAlbum(album.id);
      router.push('/dashboard/site/gallery');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <AdminShell active="Галерея" title={album?.title || 'Новый альбом'}>
      <div className="flex w-full flex-col gap-5 px-4 py-6 sm:px-6" data-testid="album-editor">
        <div className="flex flex-wrap items-center gap-2">
          <StateChip on={!!album?.isPublished} testId="album-state" />
          {album?.isPublished && (
            <a href={'/gallery/' + album.slug} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] text-brand-600 hover:underline" data-testid="album-open-site">
              На сайте <ExternalLink size={13} />
            </a>
          )}
        </div>
        <div className="grid max-w-4xl gap-4">
          <TextField value={form.title} onChange={set('title')} isInvalid={!!errors.title}>
            <Label>Название</Label>
            <Input className="rounded-xl" data-testid="album-field-title" />
            <ErrorText text={errors.title} />
          </TextField>
          <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
            <div className="flex flex-col gap-1">
              <DateInput label="Дата" value={form.eventOn || null} onChange={(v) => set('eventOn')(v ?? '')} testId="album-field-date" />
              <ErrorText text={errors.event_on} />
            </div>
            <div className="flex flex-col gap-1">
              <TournamentField value={form.tournamentId} onChange={set('tournamentId')} testId="album-field-tournament" />
              <ErrorText text={errors.tournament_id} />
            </div>
          </div>
          <TextField value={form.description} onChange={set('description')} isInvalid={!!errors.description}>
            <Label>Описание</Label>
            <TextArea className="rounded-xl" rows={3} data-testid="album-field-description" />
            <ErrorText text={errors.description} />
          </TextField>
        </div>

        {album && (
          <section className="flex flex-col gap-3 border-t border-neutral-200 pt-5" data-testid="album-photos">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="m-0 text-[15px] font-semibold">Фото · {album.items.length}</h2>
              <input
                ref={files}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                data-testid="album-photo-input"
                onChange={(e) => {
                  const list = [...(e.target.files ?? [])];
                  e.target.value = '';
                  void upload(list);
                }}
              />
              <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => files.current?.click()} data-testid="album-photo-pick">
                <ImagePlus size={15} /> JPG, PNG или WebP, до 10 МБ
              </Button>
              {progress && (
                <span className="text-[13px] text-neutral-500 tabular-nums" data-testid="album-upload-progress">
                  {progress.done} / {progress.total}
                </span>
              )}
            </div>
            {errors.photos && <ErrorText text={errors.photos} testId="album-photos-error" />}
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {album.items.map((p, i) => (
                <PhotoCard
                  key={p.id}
                  photo={p}
                  first={i === 0}
                  last={i === album.items.length - 1}
                  busy={busy}
                  onMove={(by) => move(p, by)}
                  onCover={() => void run(() => setAlbumCover(album.id, p.id))}
                  onDelete={() => void run(async () => {
                    await deletePhoto(p.id);
                    return fetchAlbum(album.id);
                  })}
                />
              ))}
            </ul>
          </section>
        )}

        {error && (
          <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="album-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-4">
          {album && (
            <Button size="sm" variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="album-delete">
              <Trash2 size={15} /> Удалить
            </Button>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy || (!!album && !changed.length)} onPress={() => void save()} data-testid="album-save">
              Сохранить
            </Button>
            {album?.isPublished ? (
              <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void publish(false)} data-testid="album-unpublish">
                Снять с публикации
              </Button>
            ) : (
              album && (
                <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish(true)} data-testid="album-publish">
                  Опубликовать
                </Button>
              )
            )}
          </span>
        </div>
      </div>
      <AlertSheet isOpen={confirm} onOpenChange={(v) => !v && setConfirm(false)} testId="album-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить альбом со всеми фото?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{album?.title}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid="album-confirm-submit">
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AdminShell>
  );
}

function PhotoCard({ photo, first, last, busy, onMove, onCover, onDelete }: {
  photo: AdminPhoto; first: boolean; last: boolean; busy: boolean; onMove: (by: -1 | 1) => void; onCover: () => void; onDelete: () => void;
}) {
  const [caption, setCaption] = useState(photo.caption);
  const [downloadable, setDownloadable] = useState(photo.downloadable);
  const saveCaption = () => {
    if (caption.trim() !== photo.caption) void updatePhoto(photo.id, { caption });
  };
  return (
    <li className="flex flex-col border border-neutral-200 bg-white" data-testid="album-photo" data-cover={String(photo.isCover)}>
      <div className="relative aspect-[4/3] bg-neutral-100">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или со старого сайта */}
        <img src={photo.url} alt="" loading="lazy" className="size-full object-cover" />
        {photo.isCover && (
          <Chip size="sm" variant="primary" className="absolute top-1.5 left-1.5" data-testid="album-photo-cover">
            Обложка
          </Chip>
        )}
        <Button isIconOnly size="sm" variant="tertiary" aria-label="Удалить фото" className="absolute top-1.5 right-1.5 rounded-full" isDisabled={busy} onPress={onDelete} data-testid="album-photo-delete">
          <X size={14} />
        </Button>
      </div>
      <div className="flex flex-col gap-2 p-2">
        <Input
          aria-label="Подпись"
          placeholder="Подпись"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          onBlur={saveCaption}
          className="h-8 rounded-xl text-[13px]"
          data-testid="album-photo-caption"
        />
        <Checkbox
          isSelected={downloadable}
          onChange={(v) => {
            setDownloadable(v);
            void updatePhoto(photo.id, { downloadable: v });
          }}
          data-testid="album-photo-downloadable"
        >
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Label className="text-[12.5px]">Можно скачать</Label>
          </Checkbox.Content>
        </Checkbox>
        <div className="flex items-center gap-1">
          <Button isIconOnly size="sm" variant="ghost" aria-label="Левее" className="rounded-xl" isDisabled={busy || first} onPress={() => onMove(-1)} data-testid="album-photo-left">
            <ArrowLeft size={14} />
          </Button>
          <Button isIconOnly size="sm" variant="ghost" aria-label="Правее" className="rounded-xl" isDisabled={busy || last} onPress={() => onMove(1)} data-testid="album-photo-right">
            <ArrowRight size={14} />
          </Button>
          {!photo.isCover && (
            <Button size="sm" variant="ghost" className="ml-auto rounded-xl text-[12px]" isDisabled={busy} onPress={onCover} data-testid="album-photo-make-cover">
              <Star size={13} /> Обложка
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

// ── Видео ────────────────────────────────────────────────────────────

function VideosTable() {
  const narrow = useNarrow();
  const list = useLoad(fetchVideos, 'videos');
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<AdminVideo | 'new' | null>(null);

  async function toggle(v: AdminVideo) {
    setBusy(v.id);
    try {
      await setVideoPublished(v.id, !v.isPublished);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const title = (v: AdminVideo) => (
    <span className="flex min-w-0 items-center gap-3">
      <Thumb src={youtubeThumbUrl(v.youtubeId)} wide />
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium" data-testid="video-title">
          {v.title}
        </span>
        <span className="block truncate text-[12px] text-neutral-500">
          {[ddmmyyyy(v.publishedOn), v.isLive ? 'трансляция' : null, v.tournament?.name].filter(Boolean).join(' · ')}
        </span>
      </span>
    </span>
  );
  const action = (v: AdminVideo) => (
    <Button size="sm" variant={v.isPublished ? 'outline' : 'primary'} className="w-32 rounded-xl" isDisabled={busy === v.id} onPress={() => void toggle(v)} data-testid="video-toggle">
      {v.isPublished ? 'Снять' : 'Опубликовать'}
    </Button>
  );
  const columns: DataColumn<AdminVideo>[] = narrow
    ? [
        { id: 'title', label: 'Видео', rowHeader: true, render: (v) => <span className="flex min-w-0 flex-col gap-1.5">{title(v)}<StateChip on={v.isPublished} /></span> },
        { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
      ]
    : [
        { id: 'title', label: 'Видео', rowHeader: true, render: title },
        { id: 'state', label: 'Состояние', className: 'w-40', render: (v) => <StateChip on={v.isPublished} /> },
        { id: 'action', label: '', align: 'right', className: 'w-40', render: action },
      ];

  return (
    <>
      <DataTable
        ariaLabel="Видео"
        testId="videos"
        rows={list.data ?? []}
        columns={columns}
        fixed={narrow}
        getId={(v) => v.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Видео не загрузились: ' + list.error : null}
        empty="Видео нет"
        search={{ placeholder: 'Название', text: (v) => v.title, testId: 'videos-search' }}
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => setOpen('new')} data-testid="video-create">
            <Plus size={15} /> Видео
          </Button>
        }
        onRowAction={(v) => setOpen(v)}
        rowProps={(v) => ({ 'data-testid': 'video-row', 'data-published': String(v.isPublished) })}
      />
      {open && <VideoDialog key={open === 'new' ? 'new' : open.id} initial={open === 'new' ? null : open} onClose={() => setOpen(null)} onChanged={() => list.reload()} />}
    </>
  );
}

const videoFields = (v: AdminVideo): VideoFields => ({ url: youtubeWatchUrl(v.youtubeId), title: v.title, publishedOn: v.publishedOn, isLive: v.isLive, tournamentId: v.tournament?.id ?? null });

function VideoDialog({ initial, onClose, onChanged }: { initial: AdminVideo | null; onClose: () => void; onChanged: () => void }) {
  const [video, setVideo] = useState<AdminVideo | null>(initial);
  const [form, setForm] = useState<VideoFields>(initial ? videoFields(initial) : { url: '', title: '', publishedOn: today(), isLive: false, tournamentId: null });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const youtubeId = useMemo(() => parseYoutubeId(form.url), [form.url]);

  const saved = video ? videoFields(video) : null;
  const changed = (Object.keys(form) as (keyof VideoFields)[]).filter((k) => !saved || form[k] !== saved[k]);
  const set = <K extends keyof VideoFields>(k: K) => (v: VideoFields[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function run(work: () => Promise<AdminVideo | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setVideo(next);
      onChanged();
      return next;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof MediaRequestError) setErrors(e.fields);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const save = () => run(async () => (!video ? createVideo(form) : changed.length ? updateVideo(video.id, Object.fromEntries(changed.map((k) => [k, form[k]]))) : video));
  const publish = (on: boolean) =>
    run(async () => {
      const current = !video || changed.length ? await save() : video;
      return current ? setVideoPublished(current.id, on) : null;
    });

  async function remove() {
    if (!video) return;
    setConfirm(false);
    setBusy(true);
    try {
      await deleteVideo(video.id);
      onChanged();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="lg" testId="video-dialog">
        <Modal.Header>
          <Modal.Heading className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {video ? video.title : 'Новое видео'}
            {video && <StateChip on={video.isPublished} testId="video-dialog-state" />}
          </Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <TextField value={form.url} onChange={set('url')} isInvalid={!!errors.url || (!!form.url.trim() && !youtubeId)}>
            <Label>Ссылка YouTube</Label>
            <Input className="rounded-xl" placeholder="https://www.youtube.com/watch?v=…" data-testid="video-field-url" />
            <ErrorText text={errors.url ?? (form.url.trim() && !youtubeId ? 'Нужна ссылка на ролик YouTube.' : undefined)} testId="video-url-error" />
          </TextField>
          {youtubeId && (
            // eslint-disable-next-line @next/next/no-img-element -- кадр ролика с серверов YouTube
            <img src={youtubeThumbUrl(youtubeId)} alt="" className="aspect-video w-full max-w-60 object-cover" data-testid="video-preview" data-youtube-id={youtubeId} />
          )}
          <TextField value={form.title} onChange={set('title')} isInvalid={!!errors.title}>
            <Label>Название</Label>
            <Input className="rounded-xl" data-testid="video-field-title" />
            <ErrorText text={errors.title} />
          </TextField>
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <div className="flex flex-col gap-1">
              <DateInput label="Дата" value={form.publishedOn || null} onChange={(v) => set('publishedOn')(v ?? '')} testId="video-field-date" />
              <ErrorText text={errors.published_on} />
            </div>
            <div className="flex pb-2">
              <Checkbox isSelected={form.isLive} onChange={set('isLive')} data-testid="video-field-live">
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <Label className="text-[14px]">Трансляция</Label>
                </Checkbox.Content>
              </Checkbox>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <TournamentField value={form.tournamentId} onChange={set('tournamentId')} testId="video-field-tournament" />
            <ErrorText text={errors.tournament_id} />
          </div>
          {error && !Object.keys(errors).length && (
            <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="video-error">
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer className="flex flex-wrap gap-2">
          {video && (
            <Button variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="video-delete">
              <Trash2 size={15} /> Удалить
            </Button>
          )}
          <Button variant="outline" className="rounded-xl" isDisabled={busy || (!!video && !changed.length)} onPress={() => void save()} data-testid="video-save">
            Сохранить
          </Button>
          {video?.isPublished ? (
            <Button variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void publish(false)} data-testid="video-unpublish">
              Снять
            </Button>
          ) : (
            <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish(true)} data-testid="video-publish">
              Опубликовать
            </Button>
          )}
        </Modal.Footer>
      </ModalSheet>
      <AlertSheet isOpen={confirm} onOpenChange={(v) => !v && setConfirm(false)} testId="video-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить видео?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{video?.title}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid="video-confirm-submit">
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}
