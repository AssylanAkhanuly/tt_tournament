'use client';

/* Наряд регионального старта ✳ (30.11.2026, роль 15, flows/15 Э15.3): «Добавить судью» — судья своего региона
   и должность (единственные заняты — подписаны, кем), «Снять» — значок с подтверждением. Что можно —
   решает сервер (`editable` у турнира); отказ — его текстом. HeroUI + Tailwind. */

import { AlertDialog, Button, Modal, Tooltip, useOverlayState } from '@heroui/react';
import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { addToBrigade, removeFromBrigade, type BrigadeMember, type RegionReferee } from '@/entities/regional';
import { PositionPicker, type RefereePosition } from '@/entities/tournament';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

export function AddToBrigadeDialog({ tournamentId, referees, brigade, onAdded }: {
  tournamentId: string;
  /** Судьи региона — кандидаты; уже стоящие в наряде отсекаются здесь. */
  referees: RegionReferee[];
  brigade: BrigadeMember[];
  onAdded: () => void;
}) {
  const state = useOverlayState();
  const [userId, setUserId] = useState<string | null>(null);
  const [position, setPosition] = useState<RefereePosition>('referee');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const free = referees.filter((r) => !brigade.some((b) => b.id === r.id));
  const taken = brigade.map((b) => ({ position: b.position as RefereePosition, name: b.name, id: b.id }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await addToBrigade(tournamentId, userId, position);
      state.close();
      setUserId(null);
      setPosition('referee');
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button size="sm" variant="secondary" className="rounded-xl" isDisabled={!free.length} data-testid="brigade-add-open">
        <Plus size={16} /> Добавить судью
      </Button>
      <ModalSheet size="sm" testId="brigade-add">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Судья в наряд</Modal.Heading>
        </Modal.Header>
        <form onSubmit={submit}>
          <Modal.Body className="flex flex-col gap-4">
            <Picker
              label="Судья"
              showLabel
              search
              value={userId}
              options={free.map((r) => ({ id: r.id, label: r.name }))}
              onChange={setUserId}
              testId="brigade-add-referee"
            />
            <PositionPicker value={position} onChange={setPosition} taken={taken} only={['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'referee']} />
            {error && <p className="m-0 text-[13px] text-red-600" data-testid="brigade-add-error">{error}</p>}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" className="rounded-xl" onPress={state.close}>
              Отмена
            </Button>
            <Button type="submit" variant="primary" className="rounded-xl" isDisabled={!userId || busy} data-testid="brigade-add-submit">
              Поставить
            </Button>
          </Modal.Footer>
        </form>
      </ModalSheet>
    </Modal>
  );
}

export function RemoveFromBrigade({ tournamentId, member, onRemoved }: { tournamentId: string; member: BrigadeMember; onRemoved: () => void }) {
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setError(null);
    try {
      await removeFromBrigade(tournamentId, member.id);
      onRemoved();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-[12px] text-red-600" data-testid="brigade-remove-error">{error}</span>}
      <AlertDialog>
        <Tooltip>
          <Button isIconOnly size="sm" variant="ghost" className="rounded-xl text-red-600" aria-label={'Снять: ' + member.name} data-testid="brigade-remove">
            <X size={16} />
          </Button>
          <Tooltip.Content>Снять из наряда</Tooltip.Content>
        </Tooltip>
        <AlertSheet className="rounded-xl" testId="brigade-remove-confirm">
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>Снять из наряда?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p className="text-[14px]">{member.name} · {member.positionLabel}</p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button slot="close" variant="tertiary" className="rounded-xl">
              Отмена
            </Button>
            <Button slot="close" variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid="brigade-remove-ok">
              Снять
            </Button>
          </AlertDialog.Footer>
        </AlertSheet>
      </AlertDialog>
    </span>
  );
}
