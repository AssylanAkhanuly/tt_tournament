'use client';

/* Публикация календаря ✳ (30.11.2026, решение владельца продукта: «публикация — в календаре, а не у каждого
   турнира; заведённые администратором турниры включают кнопку, неопубликованные правки видны цветом»). Кнопка
   в шапке календаря и таблицы турниров: число того, что ждёт публикации (черновики и правки после последней
   версии); панель справа — список этих турниров одними названиями (с датой и «Новый» / «Изменён»; подробности
   изменений — в «Публикациях» турнира, user: «не показывать подробности, только название»), галочки (по умолчанию все),
   общий комментарий и «Опубликовать». Сервер — `calendarPublishRoute` (`server/tournaments/core.ts`). */

import { Button, Checkbox, Chip, Drawer, Label, Spinner, TextArea, TextField, useOverlayState } from '@heroui/react';
import { Send } from 'lucide-react';
import { useState } from 'react';

import { fetchPendingPublications, publishCalendar, tournamentDate, type PendingPublication } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';


function Panel({ onPublished }: { onPublished: () => void }) {
  const pending = useLoad(fetchPendingPublications, 'pending');
  const [off, setOff] = useState<Set<string>>(new Set());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = pending.data ?? [];
  const chosen = list.filter((t) => !off.has(t.id));
  const toggle = (id: string, on: boolean) => setOff((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      await publishCalendar(note, chosen.length === list.length ? undefined : chosen.map((t) => t.id));
      setNote('');
      setOff(new Set());
      pending.reload();
      onPublished();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer.Body className="flex flex-col gap-4 pt-5">
        {!pending.data && !pending.error && <Spinner className="m-auto self-center" />}
        {pending.error && <p className="text-[13px] text-red-600">{pending.error}</p>}
        {pending.data && !list.length && <p className="text-[13px] text-neutral-500" data-testid="calendar-publish-empty">Всё опубликовано</p>}
        {list.map((t: PendingPublication) => (
          <section key={t.id} className="flex flex-col rounded-xl border border-amber-200 bg-amber-50/40 p-3" data-testid="calendar-publish-item" data-draft={t.draft}>
            <div className="flex items-start gap-2">
              <Checkbox isSelected={!off.has(t.id)} onChange={(on) => toggle(t.id, on)} aria-label={t.name} data-testid="calendar-publish-check">
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                </Checkbox.Content>
              </Checkbox>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[14px] font-semibold leading-snug text-neutral-900">{t.name}</p>
                <p className="m-0 text-[12px] text-neutral-500">{t.startsAt ? tournamentDate(t.startsAt) : 'Без даты'}</p>
              </div>
              <Chip size="sm" variant="soft" color="warning">{t.draft ? 'Новый' : 'Изменён'}</Chip>
            </div>
          </section>
        ))}
        {list.length > 0 && (
          <TextField value={note} onChange={setNote}>
            <Label>Комментарий</Label>
            <TextArea className="rounded-xl" rows={2} maxLength={500} data-testid="calendar-publish-note" />
          </TextField>
        )}
        {error && <p className="text-[13px] text-red-600">{error}</p>}
      </Drawer.Body>
      {list.length > 0 && (
        <Drawer.Footer className="flex justify-end gap-2">
          <Button variant="primary" className="rounded-xl" isDisabled={busy || !chosen.length} onPress={() => void publish()} data-testid="calendar-publish-submit">
            <Send size={15} /> Опубликовать{chosen.length ? ` (${chosen.length})` : ''}
          </Button>
        </Drawer.Footer>
      )}
    </>
  );
}

/** Кнопка публикации над календарём. `count` — сколько ждёт публикации (из списка турниров экрана); 0 — кнопка
 *  неактивна. После публикации экран перечитывает турниры (`onPublished`). */
export function CalendarPublish({ count, onPublished }: { count: number; onPublished: () => void }) {
  const state = useOverlayState();
  return (
    <Drawer state={state}>
      <Button size="sm" variant={count ? 'primary' : 'outline'} className="rounded-xl" isDisabled={!count} data-testid="calendar-publish-open" data-count={count}>
        <Send size={15} /> <span className="max-md:sr-only">Опубликовать</span>
        {count > 0 && <span className="ml-0.5 rounded-full bg-rose-600 px-1.5 text-[11px] font-semibold leading-4 text-white">{count}</span>}
      </Button>
      <Drawer.Backdrop>
        <SideContent>
          <SideDialog className="sm:w-[32rem]" data-testid="calendar-publish-panel">
            <Drawer.CloseTrigger aria-label="Закрыть" />
            <Drawer.Header className="border-b border-neutral-200 pb-4">
              <Drawer.Heading className="text-lg font-semibold">Публикация календаря</Drawer.Heading>
            </Drawer.Header>
            {state.isOpen && <Panel onPublished={onPublished} />}
          </SideDialog>
        </SideContent>
      </Drawer.Backdrop>
    </Drawer>
  );
}
