'use client';

/* «Скопировать» — настройки открытого разряда в другие ✳ (31.12.2026, просьба владельца продукта). Разряды — теми же карточками со
   снимком, что при заведении; куда копировать нельзя, карточка неактивна и говорит почему. */

import { Button, Modal, Spinner, Switch } from '@heroui/react';
import { useEffect, useState } from 'react';

import { copySettings, eventPhoto, fetchCopyTargets, type CopyPart, type CopyTarget } from '@/entities/tournament';
import { eventLabel } from '@/shared/lib/events';
import { ChoiceCards } from '@/shared/ui/ChoiceCards';
import { ModalSheet } from '@/shared/ui/ModalSheet';

const PARTS: { id: CopyPart; label: string }[] = [
  { id: 'schedule', label: 'Расписание' },
  { id: 'players', label: 'Участники' },
];

export function CopySettingsDialog({ tournamentId, isOpen, onOpenChange }: { tournamentId: string; isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <ModalSheet isOpen={isOpen} onOpenChange={onOpenChange} size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="copy-settings">
      <Body id={tournamentId} onClose={() => onOpenChange(false)} />
    </ModalSheet>
  );
}

function Body({ id, onClose }: { id: string; onClose: () => void }) {
  const [targets, setTargets] = useState<CopyTarget[] | null>(null);
  const [parts, setParts] = useState<CopyPart[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    fetchCopyTargets(id).then(
      (list) => {
        if (!live) return;
        setTargets(list);
        // Части, которую принять некому, не предлагаем.
        setParts(PARTS.map((p) => p.id).filter((p) => list.some((t) => t[p] === null)));
      },
      (e) => live && setError((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [id]);

  const why = (t: CopyTarget) => parts.map((p) => t[p]).find((r) => r !== null) ?? null;
  const chosen = (targets ?? []).filter((t) => picked.includes(t.id) && !why(t)).map((t) => t.id);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await copySettings(id, chosen, parts);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Скопировать настройки</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-5 pt-3">
        {!targets && !error && <Spinner className="mx-auto my-10" />}
        {targets && (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {PARTS.map((p) => (
                <Switch
                  key={p.id}
                  isSelected={parts.includes(p.id)}
                  isDisabled={targets.every((t) => t[p.id] !== null)}
                  onChange={(on) => setParts(PARTS.map((x) => x.id).filter((x) => (x === p.id ? on : parts.includes(x))))}
                  data-testid={'copy-part-' + p.id}
                >
                  <Switch.Content>
                    <Switch.Control><Switch.Thumb /></Switch.Control>
                    {p.label}
                  </Switch.Content>
                </Switch>
              ))}
            </div>
            <ChoiceCards
              label="Разряды"
              value={chosen}
              options={targets.map((t) => ({ id: t.id, label: eventLabel(t), photo: eventPhoto(t), note: why(t) ?? undefined, disabled: !parts.length || !!why(t) }))}
              onPick={(key) => setPicked(chosen.includes(key) ? chosen.filter((x) => x !== key) : [...chosen, key])}
              testId="copy-event"
            />
          </>
        )}
        {error && <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="copy-error">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>Отмена</Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!chosen.length || !parts.length || busy} onPress={() => void save()} data-testid="copy-save">Скопировать</Button>
      </Modal.Footer>
    </>
  );
}
