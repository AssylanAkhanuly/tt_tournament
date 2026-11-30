'use client';

/* «Пригласить» (flows/01 Э1.10) ✳ (30.11.2026): ФИО, год рождения, телефон и почта (хотя бы один
   контакт), роль и её область. Учётку за человека не заводят: окно выпускает одноразовую ссылку на
   7 дней, и она показывается один раз — с «Скопировать». Канала отправки нет: ссылку отправляют чем
   угодно. Если учётка с теми же контактами уже есть, окно называет её и даёт открыть карточку — роль
   можно выдать ей сразу. HeroUI + Tailwind. */

import { Button, Input, Label, Modal, TextField } from '@heroui/react';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import {
  choiceReady,
  createInvitation,
  EMPTY_CHOICE,
  RoleScopeFields,
  type AccessError,
  type AccessOptions,
  type IssuedInvitation,
  type RoleChoice,
} from '@/entities/access';
import { ModalSheet } from '@/shared/ui/ModalSheet';

const EMPTY = { name: '', birthYear: '', phone: '', email: '' };

function Field({
  label,
  value,
  onChange,
  error,
  testId,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  testId: string;
  type?: string;
}) {
  return (
    <TextField value={value} onChange={onChange} isInvalid={!!error}>
      <Label>{label}</Label>
      <Input type={type} className="rounded-xl" data-testid={testId} />
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </TextField>
  );
}

export function InviteDialog({
  isOpen,
  options,
  onClose,
  onIssued,
  onOpenUser,
}: {
  isOpen: boolean;
  options: AccessOptions | null;
  onClose: () => void;
  onIssued: () => void;
  onOpenUser: (id: string) => void;
}) {
  const [form, setForm] = useState(EMPTY);
  const [choice, setChoice] = useState<RoleChoice>(EMPTY_CHOICE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [issued, setIssued] = useState<IssuedInvitation | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const link = issued ? (typeof window === 'undefined' ? '' : window.location.origin) + issued.path : '';

  function close() {
    setForm(EMPTY);
    setChoice(EMPTY_CHOICE);
    setErrors({});
    setIssued(null);
    setCopied(false);
    onClose();
  }

  async function submit() {
    setBusy(true);
    setErrors({});
    try {
      setIssued(await createInvitation({ ...form, ...choice }));
      onIssued();
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const ready = !!form.name.trim() && !!(form.email.trim() || form.phone.trim()) && choiceReady(options, choice);

  return (
    <ModalSheet isOpen={isOpen} onOpenChange={(open) => !open && close()} testId="invite-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading>{issued ? 'Ссылка-приглашение' : 'Пригласить'}</Modal.Heading>
      </Modal.Header>
      {issued ? (
        <>
          <Modal.Body className="flex flex-col gap-3">
            <div className="text-[14px]">
              <span className="font-medium">{issued.name}</span>
              <span className="text-neutral-500"> · {issued.roleTitle}</span>
            </div>
            <div className="flex items-center gap-2">
              <Input readOnly value={link} aria-label="Ссылка" className="min-w-0 flex-1 rounded-xl font-mono text-[12px]" data-testid="invite-link" />
              <Button variant="secondary" className="shrink-0 rounded-xl" onPress={() => void copy()} data-testid="invite-copy">
                {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Скопировано' : 'Скопировать'}
              </Button>
            </div>
            <p className="m-0 text-[13px] text-neutral-500">
              Действует до {new Date(issued.expiresAt).toLocaleDateString('ru-RU')}
            </p>
            {issued.existing && (
              <div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-3 text-[14px]" data-testid="invite-existing">
                <span>
                  Учётная запись уже есть: <span className="font-medium">{issued.existing.name}</span>
                </span>
                <Button
                  variant="tertiary"
                  className="rounded-xl"
                  onPress={() => {
                    const id = issued.existing!.id;
                    close();
                    onOpenUser(id);
                  }}
                >
                  Открыть
                </Button>
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="primary" className="rounded-xl" onPress={close}>
              Готово
            </Button>
          </Modal.Footer>
        </>
      ) : (
        <>
          <Modal.Body className="flex flex-col gap-4">
            <Field label="Фамилия, имя, отчество" value={form.name} onChange={set('name')} error={errors.name} testId="invite-name" />
            <Field label="Год рождения" value={form.birthYear} onChange={set('birthYear')} error={errors.birth_year} testId="invite-year" />
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Телефон" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} testId="invite-phone" />
              <Field label="Эл. почта" type="email" value={form.email} onChange={set('email')} error={errors.email} testId="invite-email" />
            </div>
            <RoleScopeFields options={options} value={choice} onChange={setChoice} />
            {(errors.kind || errors.form) && (
              <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="invite-error">
                {errors.kind || errors.form}
              </p>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" className="rounded-xl" onPress={close}>
              Отмена
            </Button>
            <Button variant="primary" className="rounded-xl" isDisabled={busy || !ready} onPress={() => void submit()} data-testid="invite-submit">
              Получить ссылку
            </Button>
          </Modal.Footer>
        </>
      )}
    </ModalSheet>
  );
}
