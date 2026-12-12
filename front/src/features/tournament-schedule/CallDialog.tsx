'use client';

/* «Вызвать пару на стол» ✳ (09.12.2026; flows/06 Э6.5–Э6.6, решение совещания 04.11.2026). Окно: стол, пара, судья
   стола; «Вызвать» — с судьёй стола (у турнира без судей стола счёт вносит главный судья или секретарь), «Без судьи» —
   на столе нет судьи, счёт вносит главный судья; игроки счёт не вносят (решение владельца продукта 09.12.2026). Игрокам
   и судье — уведомление. Режим выбирается при вызове, а не свойством турнира или стола. */

import { Button, Modal } from '@heroui/react';
import { Megaphone, UserX } from 'lucide-react';
import { useState } from 'react';

import { callPair, type ScheduledMatch } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

export function CallDialog({ tournamentId, match, noTableReferees, onClose, onCalled }: {
  tournamentId: string;
  match: ScheduledMatch | null;
  noTableReferees: boolean;
  onClose: () => void;
  onCalled: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const call = async (noReferee: boolean) => {
    if (!match) return;
    setBusy(true);
    setError(null);
    try {
      await callPair(tournamentId, match.id, noReferee);
      onCalled();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // С судьёй — когда он на матче есть или турнир без судей стола (тогда счёт у главного судьи).
  const withReferee = !!match && (!!match.referee || noTableReferees);
  return (
    <ModalSheet isOpen={!!match} onOpenChange={(v) => !v && onClose()} size="sm" testId="call-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Вызвать на стол {match?.table}</Modal.Heading>
      </Modal.Header>
      {match && (
        <Modal.Body className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3" data-testid="call-pair">
            {[match.player1, match.player2].map((p, i) => (
              <span key={p.id} className={'flex min-w-0 items-center gap-2 ' + (i ? 'flex-row-reverse text-right' : '')}>
                <PersonAvatar name={p.name} src={p.avatar} id={p.id} size="md" />
                <span className="truncate text-[14px] font-medium">{shortName(p.name)}</span>
              </span>
            ))}
          </div>
          <p className="m-0 text-[13px] text-neutral-500" data-testid="call-referee">
            {match.referee ? 'Судья стола: ' + shortName(match.referee.name) : noTableReferees ? 'Без судей стола' : 'Судья стола не назначен'}
          </p>
          {error && <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="call-error">{error}</p>}
        </Modal.Body>
      )}
      <Modal.Footer className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" className="rounded-xl" isDisabled={busy} onPress={() => void call(true)} data-testid="call-no-referee">
          <UserX size={15} /> Без судьи
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={busy || !withReferee} onPress={() => void call(false)} data-testid="call-submit">
          <Megaphone size={15} /> Вызвать
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
