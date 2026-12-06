'use client';

/* УМО в медкарте ✳ (22.11.2026, NATIONAL.md «Медкарта: УМО»). С 04.12.2026 (просьба врача сборной: «таблица
   перенесена полностью, это очень подробно и избыточно» — docs/refs/umo6-karta-vracha-2026-12-04.md) на экране от УМО
   осталась одна вкладка — «Карта состояния» (`UmoCard.tsx`): осмотр врач заводит датой («Новый осмотр»), итог вводит
   картой. Вкладки «Сводка УМО» и девяти блоков с анализами сняты; значения анализов в базе и ручки остались, на экран
   не выводятся. Ведёт врач; штаб только смотрит — `canEdit` с сервера. */

import { AlertDialog, Button, Input, Label, Modal, Spinner, TextField, useOverlayState } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';

import {
  addUmoExam,
  deleteUmoExam,
  dmy,
  fetchUmo,
  updateUmoExam,
  useLoad,
  type Umo,
  type UmoContext,
  type UmoExam,
} from '@/entities/national';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { PageCorner } from '@/widgets/app-shell';

import { examTitle, UmoExamCard, UmoExamsTable } from './UmoCard';

const today = () => new Date().toISOString().slice(0, 10);
const blank = (): UmoContext => ({ date: today(), heightCm: '', stage: '', loadNote: '', illnesses: '', conditions: '', supplements: '', note: '' });
const fromExam = (e: UmoExam): UmoContext => ({
  date: e.date,
  heightCm: e.heightCm ? String(e.heightCm) : '',
  stage: e.stage,
  loadNote: e.loadNote,
  illnesses: e.illnesses,
  conditions: e.conditions,
  supplements: e.supplements,
  note: e.note,
});

/** Окно осмотра: новый или правка (с удалением). */
function ExamDialog({ memberId, exam, onSaved, trigger }: { memberId: string; exam?: UmoExam; onSaved: (u: Umo) => void; trigger: ReactNode }) {
  const state = useOverlayState();
  const [form, setForm] = useState<UmoContext>(exam ? fromExam(exam) : blank());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<UmoContext>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(exam ? await updateUmoExam(exam.id, form) : await addUmoExam(memberId, form));
      state.close();
      if (!exam) setForm(blank());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      {trigger}
      <ModalSheet size="sm" testId="umo-exam">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">{exam ? 'Осмотр ' + dmy(exam.date) : 'Новый осмотр'}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <TextField isRequired value={form.date} onChange={(v) => set({ date: v })}>
            <Label>Дата осмотра</Label>
            <Input type="date" className="rounded-xl" data-testid="umo-date" />
          </TextField>
          {error && <p className="m-0 text-[13px] text-red-600" data-testid="umo-error">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          {exam && <DeleteExam exam={exam} onDeleted={(u) => (state.close(), onSaved(u))} />}
          <Button variant="tertiary" className="ml-auto rounded-xl" onPress={state.close}>
            Отмена
          </Button>
          <Button variant="primary" className="rounded-xl" isDisabled={busy || !form.date} onPress={() => void save()} data-testid="umo-exam-save">
            {exam ? 'Сохранить' : 'Добавить'}
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}

function DeleteExam({ exam, onDeleted }: { exam: UmoExam; onDeleted: (u: Umo) => void }) {
  return (
    <AlertDialog>
      <Button variant="ghost" className="rounded-xl text-red-600" data-testid="umo-exam-delete">
        Удалить осмотр
      </Button>
      <AlertSheet className="rounded-xl">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить осмотр {dmy(exam.date)}?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant="danger" className="rounded-xl" onPress={() => void deleteUmoExam(exam.id).then(onDeleted)}>
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}

/** Медкарта врача и штаба ✳ (04.12.2026): осмотры таблицей; строка открывает страницу осмотра. */
export { SIDE_TABS, type SideTab } from './UmoBody';

export function UmoExamsPanel({ memberId, onOpen }: { memberId: string; onOpen: (examId: string) => void }) {
  const loaded = useLoad(() => fetchUmo(memberId), memberId + ':umo');
  const [fresh, setFresh] = useState<Umo | null>(null);
  const umo = fresh ?? loaded.data;
  if (!umo) return loaded.error ? <p className="m-0 p-5 text-[13px] text-red-600">{loaded.error}</p> : <div className="flex min-h-full flex-1 items-center justify-center" data-testid="umo-loading"><Spinner /></div>;
  return (
    <>
      {/* «Новый осмотр» — в шапке страницы, справа от заголовка ✳ (06.12.2026, просьба владельца продукта). */}
      {umo.canEdit && (
        <PageCorner>
          <ExamDialog
            memberId={memberId}
            onSaved={setFresh}
            trigger={
              <Button variant="primary" size="sm" className="rounded-xl" data-testid="umo-new">
                <Plus size={16} /> Новый осмотр
              </Button>
            }
          />
        </PageCorner>
      )}
      <UmoExamsTable umo={umo} onOpen={onOpen} />
    </>
  );
}

/** Страница осмотра ✳ (04.12.2026): заголовок и вкладки разделов кладёт страница (`render`), карту — здесь. */
export function UmoExamPanel({
  memberId,
  examId,
  onDeleted,
  render,
  person,
  side,
}: {
  person?: ComponentProps<typeof UmoExamCard>['person'];
  side?: ComponentProps<typeof UmoExamCard>['side'];
  memberId: string;
  examId: string;
  onDeleted: () => void;
  render: (title: string | null, body: ReactNode) => ReactNode;
}) {
  const loaded = useLoad(() => fetchUmo(memberId), memberId + ':umo');
  const [fresh, setFresh] = useState<Umo | null>(null);
  const umo = fresh ?? loaded.data;
  if (!umo) return render(null, loaded.error ? <p className="m-0 p-5 text-[13px] text-red-600">{loaded.error}</p> : <div className="flex min-h-full flex-1 items-center justify-center" data-testid="umo-loading"><Spinner /></div>);
  const exam = umo.exams.find((e) => e.id === examId);
  if (!exam) return render(null, <p className="m-0 p-5 text-[13px] text-neutral-500">Осмотр не найден</p>);
  const saved = (u: Umo) => (u.exams.some((e) => e.id === examId) ? setFresh(u) : onDeleted());
  return render(
    examTitle(umo, exam),
    <UmoExamCard
      umo={umo}
      exam={exam}
      person={person}
      side={side}
      onSaved={saved}
    />,
  );
}

