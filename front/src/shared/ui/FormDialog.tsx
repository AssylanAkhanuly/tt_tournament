'use client';

/* Окно с короткой формой ✳ (29.12.2026): заголовок, поля, «Отмена» и главная кнопка; ошибку сервера показывает само,
   после успеха закрывается. Поля заводятся заново на каждое открытие — их состояние держит вызывающий, а окно
   монтируют условием (`{open && <FormDialog …/>}`). HeroUI + Tailwind. */

import { Button, Modal } from '@heroui/react';
import { useState, type FormEvent, type ReactNode } from 'react';

import { ModalSheet } from './ModalSheet';

export function FormDialog({
  title,
  submit,
  danger,
  ready = true,
  size = 'sm',
  testId,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  /** Подпись главной кнопки. */
  submit: string;
  danger?: boolean;
  ready?: boolean;
  size?: 'sm' | 'md' | 'lg';
  testId?: string;
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <ModalSheet isOpen onOpenChange={(open) => !open && onClose()} size={size} testId={testId}>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{title}</Modal.Heading>
      </Modal.Header>
      <form onSubmit={send}>
        <Modal.Body className="flex flex-col gap-4">
          {children}
          {error && (
            <p role="alert" className="m-0 text-[13px] text-red-600" data-testid={testId && testId + '-error'}>
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={onClose}>
            Отмена
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} className="rounded-xl" isDisabled={!ready || busy} data-testid={testId && testId + '-submit'}>
            {submit}
          </Button>
        </Modal.Footer>
      </form>
    </ModalSheet>
  );
}
