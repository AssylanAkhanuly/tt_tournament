'use client';

/* Окно «Загрузить из Excel» на десктопе ✳ (30.11.2026). Тело — `ImportListForm`
   (на телефоне та же форма — видом в панели настроек таблицы). */

import { Button, Modal } from '@heroui/react';

import type { ListImportResult } from '@/entities/rating';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { ImportListForm } from './ImportListForm';

export function ImportListDialog({
  isOpen,
  onOpenChange,
  onDone,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (result: ListImportResult) => void;
}) {
  return (
    <ModalSheet isOpen={isOpen} onOpenChange={onOpenChange} size="lg" testId="import-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Загрузить из Excel</Modal.Heading>
      </Modal.Header>
      <Modal.Body>
        {/* Открыли заново — форма чистая: монтируется вместе с окном. */}
        {isOpen && (
          <ImportListForm
            onDone={onDone}
            foot={
              <Button variant="tertiary" className="rounded-xl" onPress={() => onOpenChange(false)}>
                Закрыть
              </Button>
            }
          />
        )}
      </Modal.Body>
    </ModalSheet>
  );
}
