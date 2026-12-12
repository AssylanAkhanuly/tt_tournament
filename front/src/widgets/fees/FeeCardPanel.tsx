'use client';

/* Карточка взноса ✳ (08.12.2026; карта ролей, роль 2, Э2.2 «год · сумма · дата · кто отметил») — окном посередине ✳
   (09.12.2026, просьба владельца продукта: «в диалоге, а не сбоку»; на телефоне — панелью снизу, как все окна).
   Спортсмен, взнос, как оплачен и кто отметил, квитанция, история из журнала. Три действия карты — и вручную, без
   квитанции: не оплачен — «Подтвердить с пометкой» и «Подтвердить»; квитанция на проверке — ещё и «Отказать с
   причиной»; оплачен экономистом — «Отказать с причиной»; подтверждён банком — кнопок нет. Сумму при подтверждении
   вводит экономист (по умолчанию — сумма взноса года). «С пометкой» и «Отказать» переключают это же окно на поле
   пометки или причины — второго окна поверх нет. */

import { Button, Chip, Input, Label, Modal, Spinner, TextArea, TextField } from '@heroui/react';
import { FileText } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { actOnFee, dmy, fetchFeeCard, receiptUrl, STATUS_LABEL, STATUS_TONE, statusOf, tenge, type FeeAction, type FeeCard } from '@/entities/fee';
import { ModalSheet } from '@/shared/ui/ModalSheet';

type Mode = 'view' | 'note' | 'reject';

function Row({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-neutral-100 py-2 text-[14px]">
      <span className="text-neutral-500">{label}</span>
      <span className="min-w-0 text-right" data-testid={testId}>
        {children}
      </span>
    </div>
  );
}

export function FeeCardPanel({ fee, payer, onClose, onChanged }: { fee: string; payer: string | null; onClose: () => void; onChanged: () => void }) {
  const [card, setCard] = useState<FeeCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [amount, setAmount] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payer) return;
    let live = true;
    fetchFeeCard(fee, payer)
      .then((c) => {
        if (!live) return;
        setCard(c);
        setError(null);
        setMode('view');
        setText('');
        setAmount(Number(c.fee.amount) ? c.fee.amount.replace(/\.00$/, '') : '');
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [fee, payer]);

  async function act(a: FeeAction) {
    if (!payer) return;
    setBusy(true);
    setError(null);
    try {
      setCard(await actOnFee(fee, payer, a));
      setMode('view');
      setText('');
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = card && card.payer.id === payer ? card : null;
  const p = shown?.payment ?? null;
  const status = statusOf(p);
  const editable = !!shown && p?.method !== 'bank';
  const canConfirm = editable && status !== 'paid';
  const canReject = editable && status !== 'unpaid';
  const amountOk = Number(amount.replace(',', '.').replace(/\s/g, '')) > 0;

  return (
    <ModalSheet size="md" testId="fee-card" isOpen={!!payer} onOpenChange={(v) => !v && onClose()}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{shown?.payer.name ?? ''}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col">
        {!shown && !error && <Spinner size="sm" />}
        {shown && (
          <>
            {shown.payer.club && <Row label="Клуб">{shown.payer.club}</Row>}
            {shown.payer.region && <Row label="Регион">{shown.payer.region}</Row>}
            <Row label="Платёж">{shown.fee.title}</Row>
            <Row label="Год">{shown.fee.year}</Row>
            {p?.status === 'paid' && (
              <Row label="Сумма" testId="fee-card-amount">
                <span className="tabular-nums">{tenge(p.amount)}</span>
              </Row>
            )}
            <Row label="Состояние" testId="fee-card-status">
              <Chip size="sm" variant="soft" color={STATUS_TONE[status]} data-status={status}>
                {STATUS_LABEL[status]}
              </Chip>
            </Row>
            {p?.paidOn && <Row label="Дата">{dmy(p.paidOn)}</Row>}
            {p?.methodLabel && (
              <Row label="Как оплачен" testId="fee-card-method">
                {p.methodLabel}
              </Row>
            )}
            {p?.decidedBy && (
              <Row label={status === 'paid' ? 'Кто отметил' : 'Кто решил'} testId="fee-card-decided">
                {p.decidedBy}
              </Row>
            )}
            {p?.note && (
              <Row label="Пометка" testId="fee-card-note">
                {p.note}
              </Row>
            )}
            {p?.reason && status === 'unpaid' && (
              <Row label="Причина" testId="fee-card-reason">
                {p.reason}
              </Row>
            )}
            {p?.hasReceipt && (
              <Row label="Квитанция">
                <a href={receiptUrl(p.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline" data-testid="fee-card-receipt">
                  <FileText size={14} /> {dmy(p.receiptUploadedAt)}
                </a>
              </Row>
            )}

            {canConfirm && mode !== 'reject' && (
              <TextField value={amount} onChange={setAmount} className="mt-4">
                <Label>Сумма, ₸</Label>
                <Input inputMode="decimal" data-testid="fee-amount" />
              </TextField>
            )}
            {mode !== 'view' && (
              <TextField value={text} onChange={setText} className="mt-3" autoFocus>
                <Label>{mode === 'reject' ? 'Причина' : 'Пометка'}</Label>
                <TextArea rows={3} placeholder={mode === 'note' ? 'Например: сверено с выпиской' : undefined} data-testid={mode === 'reject' ? 'fee-reason' : 'fee-note'} />
              </TextField>
            )}

            {mode === 'view' && shown.history.length > 0 && (
              <div className="mt-4 flex flex-col gap-2" data-testid="fee-card-history">
                <h3 className="m-0 text-[13px] font-semibold text-neutral-700">История</h3>
                {shown.history.map((h, i) => (
                  <div key={i} className="flex flex-col text-[13px]" data-testid="fee-history-row">
                    <span>
                      <span className="font-medium">{h.action}</span> · {h.who}
                    </span>
                    <span className="text-neutral-500">
                      {dmy(h.at)}
                      {h.details
                        .filter((d) => d.label !== 'Состояние')
                        .map((d) => ` · ${d.label}: ${d.after ?? ''}`)
                        .join('')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {error && (
          <p className="mt-3 mb-0 text-[13px] text-red-600" data-testid="fee-dialog-error">
            {error}
          </p>
        )}
      </Modal.Body>
      {shown && (canConfirm || canReject) && (
        <Modal.Footer className="flex flex-wrap justify-end gap-2">
          {mode === 'view' ? (
            <>
              {canReject && (
                <Button variant="danger-soft" onPress={() => setMode('reject')} data-testid="fee-reject-open">
                  Отказать с причиной
                </Button>
              )}
              {canConfirm && (
                <>
                  <Button variant="secondary" isDisabled={!amountOk} onPress={() => setMode('note')} data-testid="fee-confirm-note-open">
                    Подтвердить с пометкой
                  </Button>
                  <Button variant="primary" isDisabled={busy || !amountOk} onPress={() => void act({ do: 'confirm', amount })} data-testid="fee-confirm">
                    Подтвердить
                  </Button>
                </>
              )}
            </>
          ) : (
            <>
              <Button variant="tertiary" onPress={() => (setMode('view'), setText(''))}>
                Назад
              </Button>
              <Button
                variant={mode === 'reject' ? 'danger' : 'primary'}
                isDisabled={busy || !text.trim() || (mode === 'note' && !amountOk)}
                onPress={() => void act(mode === 'reject' ? { do: 'reject', reason: text } : { do: 'confirm_note', note: text, amount })}
                data-testid="fee-dialog-submit"
              >
                {mode === 'reject' ? 'Отказать' : 'Подтвердить'}
              </Button>
            </>
          )}
        </Modal.Footer>
      )}
    </ModalSheet>
  );
}
