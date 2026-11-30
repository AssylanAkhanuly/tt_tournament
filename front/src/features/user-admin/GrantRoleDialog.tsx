'use client';

/* «Выдать роль» (flows/01 Э1.11) ✳ (30.11.2026): роль из списка и её область — по роли. Правила выдачи
   (какая область у какой роли, нет ли уже такой, должности турнира — не здесь) проверяет сервер; его
   отказ — красным над кнопками, окно остаётся открытым. HeroUI + Tailwind. */

import { Button, Modal } from '@heroui/react';
import { useState } from 'react';

import { choiceReady, EMPTY_CHOICE, grantRole, RoleScopeFields, type AccessOptions, type AdminUser, type RoleChoice } from '@/entities/access';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function GrantRoleDialog({
  user,
  options,
  isOpen,
  onClose,
  onGranted,
}: {
  user: Pick<AdminUser, 'id' | 'name'>;
  options: AccessOptions | null;
  isOpen: boolean;
  onClose: () => void;
  onGranted: (u: AdminUser) => void;
}) {
  const [choice, setChoice] = useState<RoleChoice>(EMPTY_CHOICE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setChoice(EMPTY_CHOICE);
    setError(null);
    onClose();
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      onGranted(await grantRole(user.id, choice));
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalSheet isOpen={isOpen} onOpenChange={(open) => !open && close()} testId="grant-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading>Выдать роль</Modal.Heading>
        <p className="m-0 text-[13px] text-neutral-500">{user.name}</p>
      </Modal.Header>
      <Modal.Body>
        <RoleScopeFields options={options} value={choice} onChange={setChoice} />
        {error && (
          <p className="m-0 pt-3 text-[13px] text-red-600" role="alert" data-testid="grant-error">
            {error}
          </p>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={close}>
          Отмена
        </Button>
        <Button
          variant="primary"
          className="rounded-xl"
          isDisabled={busy || !choiceReady(options, choice)}
          onPress={() => void submit()}
          data-testid="grant-submit"
        >
          Выдать
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
