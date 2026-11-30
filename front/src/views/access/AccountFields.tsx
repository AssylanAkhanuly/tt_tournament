'use client';

/* Поля новой учётки — общие у регистрации (Э0.5, Э0.7) и принятия приглашения (Э0.6) ✳ (30.11.2026):
   почта (ею входят), телефон, пароль дважды. Вход по паролю — временный, до Smart Bridge (ТЗ §2,
   QUESTIONS 19). Ошибка поля — под полем, текстом сервера. */

import { TextInput } from '@/shared/kit/app';
import type { NewAccount } from '@/entities/access';

export const EMPTY_ACCOUNT: NewAccount = { email: '', phone: '', password: '', confirmPassword: '' };

export function FieldError({ text, testId }: { text?: string; testId?: string }) {
  return text ? (
    <span className="-mt-2 text-[12px] leading-snug text-red-600" data-testid={testId}>
      {text}
    </span>
  ) : null;
}

export function AccountFields({
  value,
  onChange,
  errors,
  emailLocked,
}: {
  value: NewAccount;
  onChange: (v: NewAccount) => void;
  errors: Record<string, string>;
  /** Почта из приглашения — та, на которую звали. */
  emailLocked?: boolean;
}) {
  const set = (k: keyof NewAccount) => (v: string) => onChange({ ...value, [k]: v });
  return (
    <>
      {!emailLocked && (
        <>
          <TextInput label="Эл. почта" type="email" autoComplete="email" value={value.email} onChange={set('email')} bad={!!errors.email} />
          <FieldError text={errors.email} testId="error-email" />
        </>
      )}
      <TextInput label="Телефон" autoComplete="tel" value={value.phone} onChange={set('phone')} bad={!!errors.phone} placeholder="+7 701 123 45 67" />
      <FieldError text={errors.phone} testId="error-phone" />
      <TextInput label="Пароль" type="password" autoComplete="new-password" value={value.password} onChange={set('password')} bad={!!errors.password} />
      <FieldError text={errors.password} testId="error-password" />
      <TextInput
        label="Пароль ещё раз"
        type="password"
        autoComplete="new-password"
        value={value.confirmPassword}
        onChange={set('confirmPassword')}
        bad={!!errors.confirm_password}
      />
      <FieldError text={errors.confirm_password} testId="error-confirm" />
    </>
  );
}
