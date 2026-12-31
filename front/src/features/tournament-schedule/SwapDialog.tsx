'use client';

/* «Замена» ✳ (31.12.2026, просьба федерации: «группы объявлены, а кто-то не попадает — чтобы мы могли сами заменить»): двое меняются
   местами в группах или сетке, или на место одного встаёт участник, которого в расписании нет. Кого можно — решает сервер (`swap` снимка). */

import { Button, Modal, toast } from '@heroui/react';
import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';

import { swapScheduled, type Schedule, type SwapPerson } from '@/entities/tournament';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

/** С кем этот может поменяться: не сам и не из своей группы. */
const partners = (list: SwapPerson[], who: SwapPerson | undefined) => list.filter((p) => who && p.id !== who.id && (!p.placed || p.group === null || p.group !== who.group));
export const canSwap = (s: Schedule) => s.swap.some((p) => p.placed && partners(s.swap, p).length > 0);
const label = (p: SwapPerson) => p.name + (p.groupName ? ' · Группа ' + p.groupName : p.placed ? '' : ' · Не в расписании');

export function SwapDialog({ schedule, tournamentId, onDone }: { schedule: Schedule; tournamentId: string; onDone: (s: Schedule) => void }) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const [by, setBy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = schedule.swap.find((p) => p.id === who);
  const to = partners(schedule.swap, from);

  async function save() {
    if (!who || !by) return;
    setBusy(true);
    try {
      onDone(await swapScheduled(tournamentId, who, by));
      setOpen(false);
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      isOpen={open}
      onOpenChange={(v) => {
        setOpen(v);
        setWho(null);
        setBy(null);
      }}
    >
      <Button variant="outline" size="sm" className="rounded-xl" aria-label="Замена" data-testid="schedule-swap">
        <ArrowLeftRight size={16} /> <span className="max-md:hidden">Замена</span>
      </Button>
      <ModalSheet className="rounded-xl" testId="swap-dialog">
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Замена</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-5 pt-4">
          <Picker
            label="Кого" showLabel search testId="swap-who" value={who}
            options={schedule.swap.filter((p) => p.placed).map((p) => ({ id: p.id, label: label(p) }))}
            onChange={(id) => {
              setWho(id);
              setBy(null);
            }}
          />
          <Picker key={who} label="На кого" showLabel search testId="swap-by" value={by} isDisabled={!from} options={to.map((p) => ({ id: p.id, label: label(p) }))} onChange={setBy} />
        </Modal.Body>
        <Modal.Footer className="flex justify-end">
          <Button variant="primary" className="rounded-xl" isDisabled={!by || busy} onPress={() => void save()} data-testid="swap-save">Заменить</Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
