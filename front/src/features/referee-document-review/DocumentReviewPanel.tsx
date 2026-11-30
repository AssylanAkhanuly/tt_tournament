'use client';

/* Разбор документа судьи ✳ (30.11.2026; flows/05 Э5.6, Э5.9; REFEREES.md «Документы»). Щелчок по строке
   «Документов» открывает панель справа (на телефоне — снизу): кто подал, вид, документ, когда, файл и
   решение. Баллы стоят подсказкой сервера по таблицам Положения — решает председатель: «Принять» с ними
   или со своими. У удостоверения вместо баллов — категория (заявленная судьёй), баллы — её S2.
   «Отклонить» просит причину — она уходит судье; без причины кнопка неактивна (Э5.9). Решённый документ
   только смотреть. HeroUI `Drawer` (`SidePanel`) + Tailwind. */

import { Button, Drawer, Input, Label, TextArea, TextField } from '@heroui/react';
import { FileText, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import {
  day,
  decideDocument,
  DocumentStatusChip,
  pointsText,
  type Catalog,
  type RefereeDocument,
} from '@/entities/referee';
import { Picker } from '@/shared/ui/Picker';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

function Row({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex gap-4 border-b border-neutral-100 py-2.5 text-[14px]" data-testid={testId}>
      <span className="w-32 shrink-0 text-neutral-500">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

function Review({ doc, catalog, onDecided, onOpenReferee }: {
  doc: RefereeDocument;
  catalog: Catalog | null;
  onDecided: (d: RefereeDocument) => void;
  onOpenReferee: (id: string) => void;
}) {
  const open = doc.status === 'submitted';
  const isCertificate = doc.kind === 'category';
  const [category, setCategory] = useState(doc.category);
  const [points, setPoints] = useState(pointsText(doc.suggested));
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const categoryPoints = catalog?.categories.find((c) => c.id === category)?.points ?? null;

  async function decide(accept: boolean) {
    setBusy(true);
    setError(null);
    try {
      onDecided(
        await decideDocument(
          doc.id,
          accept
            ? isCertificate
              ? { decision: 'accept', category }
              : { decision: 'accept', points: Number(points.replace(',', '.')) }
            : { decision: 'reject', reason: reason.trim() },
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer.Body className="flex flex-col pt-2">
        <button
          type="button"
          className="mb-3 flex items-center gap-3 rounded-xl text-left hover:bg-neutral-50"
          onClick={() => onOpenReferee(doc.referee.id)}
          data-testid="review-referee"
        >
          <PersonAvatar name={doc.referee.name} src={doc.referee.avatar} id={doc.referee.id} size="md" />
          <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{doc.referee.name}</span>
          <UserRound size={16} className="text-neutral-400" />
        </button>
        <Row label="Вид">{doc.kindLabel}</Row>
        <Row label="Документ">{doc.title}</Row>
        {doc.eventDate && <Row label="Дата">{day(doc.eventDate)}</Row>}
        {doc.outsideRegion && <Row label="Регион">вне региона учёта, коэффициент 1,5</Row>}
        {isCertificate && !open && <Row label="Категория">{doc.categoryLabel}</Row>}
        <Row label="Подан">{day(doc.submittedAt)}</Row>
        <Row label="Файл">
          <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-brand-700 underline" data-testid="review-file">
            <FileText size={15} /> {doc.fileName}
          </a>
        </Row>
        <Row label="Решение" testId="review-state">
          <span className="flex flex-col items-start gap-1">
            <DocumentStatusChip doc={doc} />
            {doc.decidedBy && (
              <span className="text-[12.5px] text-neutral-500">
                {doc.decidedBy.name}, {day(doc.decidedAt)}
              </span>
            )}
            {doc.status === 'rejected' && <span className="text-[13px] text-red-600" data-testid="review-reason">{doc.reason}</span>}
          </span>
        </Row>

        {open && !rejecting && (
          <div className="flex flex-col gap-3 pt-5">
            {isCertificate ? (
              <>
                <Picker
                  label="Категория"
                  showLabel
                  value={category}
                  options={(catalog?.categories ?? []).map((c) => ({ id: c.id, label: c.label }))}
                  onChange={setCategory}
                  testId="review-category"
                />
                <span className="text-[13px] text-neutral-500" data-testid="review-category-points">
                  Баллы: {pointsText(categoryPoints)}
                </span>
              </>
            ) : (
              <TextField value={points} onChange={setPoints} className="flex flex-col gap-1.5">
                <Label>Баллы</Label>
                <Input inputMode="decimal" className="w-32 rounded-xl max-md:text-[16px]" data-testid="review-points" />
              </TextField>
            )}
          </div>
        )}
        {open && rejecting && (
          <TextField className="pt-5" value={reason} onChange={setReason} autoFocus isRequired>
            <Label>Причина отказа</Label>
            <TextArea className="rounded-xl" rows={3} maxLength={1000} data-testid="review-reason-input" />
          </TextField>
        )}
        {error && (
          <p className="pt-3 text-[13px] text-red-600" role="alert" data-testid="review-error">
            {error}
          </p>
        )}
      </Drawer.Body>
      {open && (
        <Drawer.Footer className="flex justify-end gap-2">
          {rejecting ? (
            <>
              <Button variant="tertiary" className="rounded-xl" onPress={() => setRejecting(false)}>
                Назад
              </Button>
              <Button variant="danger" className="rounded-xl" isDisabled={!reason.trim() || busy} onPress={() => void decide(false)} data-testid="review-reject-confirm">
                Отклонить
              </Button>
            </>
          ) : (
            <>
              <Button variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setRejecting(true)} data-testid="review-reject">
                Отклонить
              </Button>
              <Button
                variant="primary"
                className="rounded-xl"
                isDisabled={busy || (isCertificate ? !category : !points.trim())}
                onPress={() => void decide(true)}
                data-testid="review-accept"
              >
                Принять
              </Button>
            </>
          )}
        </Drawer.Footer>
      )}
    </>
  );
}

export function DocumentReviewPanel({ doc, catalog, onClose, onDecided, onOpenReferee }: {
  /** Открытый документ; `null` — панель закрыта. */
  doc: RefereeDocument | null;
  catalog: Catalog | null;
  onClose: () => void;
  /** Решение записано — очередь перечитывается, панель показывает решённый документ. */
  onDecided: (d: RefereeDocument) => void;
  onOpenReferee: (id: string) => void;
}) {
  return (
    <Drawer.Backdrop isOpen={doc !== null} onOpenChange={(v) => !v && onClose()}>
      <SideContent>
        <SideDialog className="sm:w-[30rem]" data-testid="review-panel">
          <Drawer.CloseTrigger aria-label="Закрыть" />
          <Drawer.Header className="border-b border-neutral-200 pb-4">
            <Drawer.Heading className="text-lg font-semibold">Документ</Drawer.Heading>
          </Drawer.Header>
          {doc && <Review key={doc.id + doc.status} doc={doc} catalog={catalog} onDecided={onDecided} onOpenReferee={onOpenReferee} />}
        </SideDialog>
      </SideContent>
    </Drawer.Backdrop>
  );
}
