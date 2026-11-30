'use client';

/* Публикация турнира ✳ (30.11.2026, решение владельца продукта; TZ.md §4.3, сервер — `publication.ts`).
   Полоса на «Сведениях»: состояние (черновик или номер опубликованной версии, есть ли неопубликованная
   правка) и кнопки. «Опубликовать» и «Публикации» открывают одну панель справа: сверху — что уйдёт в
   новую версию и комментарий к ней, ниже — все версии с изменениями, новые первыми. Кто может
   публиковать, решает сервер (`canPublish`); зрителю — только номер версии и история. */

import { Button, Chip, Drawer, Label, Spinner, TextArea, TextField, useOverlayState } from '@heroui/react';
import { History, Send } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { publishTournament, usePublications, type PublicationChange, type TournamentSummary } from '@/entities/tournament';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

import { FIELD_LABEL, shown, valueText } from './labels';

const when = (d: Date) => d.toLocaleDateString('ru-RU') + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

function Changes({ list, first = false, testId }: { list: PublicationChange[]; first?: boolean; testId: string }) {
  const rows = list.filter((c) => shown(c.field));
  if (!rows.length) return <p className="m-0 text-[13px] text-neutral-500">Без изменений сведений</p>;
  return (
    <dl className="m-0 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-[13px]" data-testid={testId}>
      {rows.map((c) => (
        <div key={c.field} className="contents" data-testid="publication-change" data-field={c.field}>
          <dt className="text-neutral-500">{FIELD_LABEL[c.field]}</dt>
          <dd className="m-0 min-w-0 break-words">
            {!first && (
              <>
                <span className="text-neutral-400 line-through">{valueText(c.field, c.before)}</span>
                <span className="px-1.5 text-neutral-400">→</span>
              </>
            )}
            <span className="font-medium text-neutral-900">{valueText(c.field, c.after)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Panel({ t, onPublished }: { t: TournamentSummary; onPublished: () => void }) {
  const history = usePublications(t.id);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const h = history.data;
  const pending = h?.pending?.filter((c) => shown(c.field)) ?? [];
  const canPublish = t.canPublish && !!h && (h.draft || pending.length > 0);

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      await publishTournament(t.id, note);
      setNote('');
      history.reload();
      onPublished();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer.Body className="flex flex-col gap-6 pt-5">
        {!h && <Spinner className="m-auto" />}
        {history.error && <p className="text-[13px] text-red-600">{history.error}</p>}
        {h && t.canPublish && (h.draft || pending.length > 0) && (
          <section className="flex flex-col gap-3" data-testid="publication-pending">
            <h3 className="m-0 text-[13px] font-semibold text-neutral-700">{h.draft ? 'Первая публикация' : 'Не опубликовано'}</h3>
            <Changes list={h.draft ? (h.pending ?? []) : pending} first={h.draft} testId="publication-pending-changes" />
            <TextField value={note} onChange={setNote}>
              <Label>Комментарий</Label>
              <TextArea className="rounded-xl" rows={2} maxLength={500} data-testid="publication-note" />
            </TextField>
          </section>
        )}
        {h && h.versions.length === 0 && !t.canPublish && <p className="text-[13px] text-neutral-500">Публикаций нет</p>}
        {h &&
          h.versions.map((v) => (
            <section key={v.version} className="flex flex-col gap-2 border-t border-neutral-200 pt-4" data-testid="publication-version" data-version={v.version}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="m-0 text-[14px] font-semibold">Версия {v.version}</h3>
                <span className="text-[12px] text-neutral-500">
                  {when(v.publishedAt)}
                  {v.publishedBy ? ' · ' + v.publishedBy : ''}
                </span>
              </div>
              {v.note && <p className="m-0 text-[13px] text-neutral-700 italic">{v.note}</p>}
              <Changes list={v.changes} first={v.first} testId="publication-version-changes" />
            </section>
          ))}
        {error && (
          <p className="text-[13px] text-red-600" role="alert" data-testid="publication-error">
            {error}
          </p>
        )}
      </Drawer.Body>
      {canPublish && (
        <Drawer.Footer className="flex justify-end gap-2">
          <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish()} data-testid="publication-submit">
            <Send size={15} /> Опубликовать
          </Button>
        </Drawer.Footer>
      )}
    </>
  );
}

/** `before` — слева от состояния (отметка «Отменён»), `actions` — рядом с кнопками (отмена и перенос ✳ 30.11.2026). */
export function PublicationBar({ t, onPublished, before, actions }: { t: TournamentSummary; onPublished: () => void; before?: ReactNode; actions?: ReactNode }) {
  const state = useOverlayState();
  const draft = !t.publication;
  const dirty = t.canPublish && !!t.hasUnpublishedChanges;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="publication-bar" data-state={draft ? 'draft' : dirty ? 'changed' : 'published'}>
      {before}
      {draft ? (
        <Chip size="sm" variant="soft" color="warning" data-testid="publication-status">
          Черновик
        </Chip>
      ) : (
        <Chip size="sm" variant="soft" color="success" data-testid="publication-status">
          Версия {t.publication!.version} · {t.publication!.publishedAt.toLocaleDateString('ru-RU')}
        </Chip>
      )}
      {!draft && dirty && (
        <Chip size="sm" variant="soft" color="warning" data-testid="publication-dirty">
          Есть неопубликованные изменения
        </Chip>
      )}
      <span className="ml-auto flex gap-2">
        {actions}
        <Drawer state={state}>
          {t.canPublish && (draft || dirty) ? (
            <Button size="sm" variant="primary" className="rounded-xl" data-testid="publication-open">
              <Send size={15} /> {draft ? 'Опубликовать' : 'Опубликовать изменения'}
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={draft} data-testid="publication-open">
              <History size={15} /> Публикации
            </Button>
          )}
          <Drawer.Backdrop>
            <SideContent>
              <SideDialog className="sm:w-[30rem]" data-testid="publication-panel">
                <Drawer.CloseTrigger aria-label="Закрыть" />
                <Drawer.Header className="border-b border-neutral-200 pb-4">
                  <Drawer.Heading className="text-lg font-semibold">Публикации</Drawer.Heading>
                </Drawer.Header>
                {state.isOpen && <Panel t={t} onPublished={onPublished} />}
              </SideDialog>
            </SideContent>
          </Drawer.Backdrop>
        </Drawer>
      </span>
    </div>
  );
}
