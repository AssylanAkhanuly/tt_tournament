'use client';

/* «Настройки» судей тура Лиги ✳ (30.12.2026, просьба владельца продукта: «как у турниров») — шестерёнкой в углу страницы:
   «Без судей стола» — расписание собирается без них, счёт вносит главный судья тура или администратор Лиги.
   Черновиком: на сервер уходит по «Сохранить». */

import { Button, Label, Modal, Switch, toast, useOverlayState } from '@heroui/react';
import { useState } from 'react';

import { setTourNoReferees, type TourDetail } from '@/entities/league';
import { SettingsButton } from '@/features/tournament-settings';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function TourSettings({ tour, onChanged }: { tour: TourDetail; onChanged: () => void }) {
  const saved = tour.schedule.noTableReferees;
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const state = useOverlayState({ onOpenChange: (open) => open && setValue(saved) });

  async function save() {
    setBusy(true);
    try {
      await setTourNoReferees(tour.id, value);
      state.close();
      onChanged();
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <SettingsButton />
      <ModalSheet size="md" testId="tour-settings">
        <Modal.Header className="border-b border-neutral-200 pb-4">
          <Modal.Heading className="text-lg font-semibold">Настройки</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="pt-5">
          <Switch isSelected={value} onChange={setValue} className="w-full" data-testid="no-table-referees">
            <Switch.Content className="w-full justify-between">
              <Label className="text-[14px] font-medium">Без судей стола</Label>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
        </Modal.Body>
        <Modal.Footer className="flex justify-end gap-2">
          <Button variant="tertiary" className="rounded-xl" isDisabled={busy || value === saved} onPress={() => setValue(saved)}>
            Отменить
          </Button>
          <Button variant="primary" className="rounded-xl" isDisabled={busy || value === saved} onPress={() => void save()} data-testid="tour-settings-save">
            Сохранить
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
