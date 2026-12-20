'use client';

/* Карточка регистрации у технического специалиста ✳ (20.12.2026; роль 26, Э26.2): документ рядом с данными — их и
   сверяют. Два решения: подтвердить или вернуть, написав, что исправить; второе переключает это же окно на поле. */

import { Button, Chip, Modal, TextArea, TextField, Label } from '@heroui/react';
import { useState } from 'react';

import { decideRegistration, REGISTRATION_TONE, type Registration, type RegistrationDecision } from '@/entities/access';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { dmy, Fact, IdentityDocument, RegistrationFacts } from './RegistrationFacts';

/** `key` — учётка и подача: открыли другую, поле и ошибка прежней не остаются. */
export function RegistrationCard({ r, onClose, onDecided }: { r: Registration; onClose: () => void; onDecided: () => void }) {
  const [asking, setAsking] = useState(false);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(d: RegistrationDecision) {
    setBusy(true);
    setError(null);
    try {
      await decideRegistration(r, d);
      onDecided();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <ModalSheet size="lg" testId="registration-card" isOpen onOpenChange={(v) => !v && onClose()}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {r.name}
          <Chip size="sm" variant="soft" color={REGISTRATION_TONE[r.status]} data-testid="registration-card-status">
            {r.statusLabel}
          </Chip>
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        <IdentityDocument r={r} />
        <div className="flex flex-col">
          <RegistrationFacts r={r} />
          {r.email && <Fact label="Почта">{r.email}</Fact>}
          {r.phone && <Fact label="Телефон">{r.phone}</Fact>}
          <Fact label="Подана">{dmy(r.submittedAt)}</Fact>
          {r.decidedBy && <Fact label="Кто решил">{r.decidedBy}</Fact>}
          {r.comment && <Fact label="Что исправить" testId="registration-card-comment">{r.comment}</Fact>}
        </div>
        {asking && (
          <TextField value={comment} onChange={setComment} autoFocus>
            <Label>Что исправить</Label>
            <TextArea rows={3} maxLength={1000} data-testid="registration-ask-text" />
          </TextField>
        )}
        {error && (
          <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="registration-card-error">
            {error}
          </p>
        )}
      </Modal.Body>
      {r.status === 'pending' && (
        <Modal.Footer className="flex flex-wrap justify-end gap-2">
          {asking ? (
            <>
              <Button variant="tertiary" onPress={() => setAsking(false)}>
                Назад
              </Button>
              <Button variant="primary" isDisabled={busy || !comment.trim()} onPress={() => void decide({ decision: 'changes', comment })} data-testid="registration-ask-send">
                Отправить
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" isDisabled={busy} onPress={() => setAsking(true)} data-testid="registration-ask">
                Запросить исправления
              </Button>
              <Button variant="primary" isDisabled={busy} onPress={() => void decide({ decision: 'confirm' })} data-testid="registration-confirm">
                Подтвердить
              </Button>
            </>
          )}
        </Modal.Footer>
      )}
    </ModalSheet>
  );
}
