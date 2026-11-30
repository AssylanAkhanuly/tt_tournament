'use client';

/* Свои контакты ✳ (30.11.2026, flows/14 Э14.9, flows/00j Э0.8; ACCESS.md «Свои данные»): телефон и
   почта — человек меняет их себе сам, сразу. Черновиком: «Отменить» и «Сохранить» активны, только когда
   что-то изменено; отказ сервера — под своим полем. Правила (формат, чужая почта, почту — логин — не
   стереть) — на сервере. HeroUI + Tailwind. */

import { Button, Input, Label, TextField } from '@heroui/react';
import { useState } from 'react';

import { ContactsRefused, saveMyContacts, type MyProfile } from '@/entities/session';

function Field({ label, value, onChange, error, type, testId, placeholder }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type: string;
  testId: string;
  placeholder: string;
}) {
  return (
    // Проверка — сервером: `aria`, а не родная, иначе отказ держит поле «невалидным» и форма не уходит.
    <TextField value={value} onChange={onChange} isInvalid={!!error} validationBehavior="aria" className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input type={type} placeholder={placeholder} className="rounded-xl max-md:text-[16px]" data-testid={testId} />
      {error && (
        <span className="text-[12px] text-red-600" data-testid={testId + '-error'}>
          {error}
        </span>
      )}
    </TextField>
  );
}

export function ContactsForm({ profile, onSaved }: { profile: MyProfile; onSaved: (p: MyProfile) => void }) {
  const initial = { email: profile.email ?? '', phone: profile.phone ?? '' };
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<ContactsRefused['fields']>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const changed = draft.email !== initial.email || draft.phone !== initial.phone;

  async function save() {
    setBusy(true);
    setErrors({});
    setFailure(null);
    try {
      const next = await saveMyContacts(draft);
      setDraft({ email: next.email ?? '', phone: next.phone ?? '' });
      setSaved(true);
      onSaved(next);
    } catch (e) {
      if (e instanceof ContactsRefused) setErrors(e.fields);
      else setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const edit = (k: 'email' | 'phone') => (v: string) => {
    setSaved(false);
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="contacts-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) void save();
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Телефон" type="tel" placeholder="+77011234567" value={draft.phone} onChange={edit('phone')} error={errors.phone} testId="contacts-phone" />
        <Field label="Почта" type="email" placeholder="name@example.kz" value={draft.email} onChange={edit('email')} error={errors.email} testId="contacts-email" />
      </div>
      {failure && (
        <p className="m-0 text-[13px] text-red-600" data-testid="contacts-error">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {saved && !changed && (
          <span className="mr-auto text-[13px] text-green-700" data-testid="contacts-saved">
            Сохранено
          </span>
        )}
        <Button
          variant="tertiary"
          className="rounded-xl max-md:flex-1"
          isDisabled={!changed || busy}
          onPress={() => {
            setDraft(initial);
            setErrors({});
          }}
          data-testid="contacts-cancel"
        >
          Отменить
        </Button>
        <Button variant="primary" className="rounded-xl max-md:flex-1" isDisabled={!changed || busy} onPress={() => void save()} data-testid="contacts-save">
          Сохранить
        </Button>
      </div>
    </form>
  );
}
