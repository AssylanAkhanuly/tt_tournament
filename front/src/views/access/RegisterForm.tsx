'use client';

/* Регистрация по шагам ✳ (20.12.2026, просьба владельца продукта; ACCESS.md «Регистрация спортсмена»; ✳ 21.12.2026 — и судьи,
   те же шаги):
   данные о себе → документ → вход и две отметки — согласие на обработку данных и достоверность. Проверяет сервер, один раз
   в конце: ошибка возвращает на шаг, где её поле. После — сразу в кабинет, с полосой «профиль не подтверждён». */

import { Button } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { signup, type AccessError, type NewAccount, type PersonalData } from '@/entities/access';
import { afterSignIn, toUser, useSession } from '@/entities/session';
import { IdentityField, PersonalFields, Tick } from '@/features/player-registration';
import { Stepper } from '@/shared/ui/Stepper';

import { AccountFields, EMPTY_ACCOUNT } from './AccountFields';

const STEPS = ['Данные', 'Документ', 'Вход'];
/** Поля первых двух шагов, как их называет сервер; остальные — на последнем. */
const STEP_FIELDS = [['name', 'birth_date', 'sex', 'region'], ['identity']];
const stepOf = (fields: Record<string, string>) => {
  const i = STEP_FIELDS.findIndex((names) => names.some((n) => fields[n]));
  return i < 0 ? STEPS.length - 1 : i;
};

export function RegisterForm({ as }: { as: 'player' | 'referee' }) {
  const router = useRouter();
  const { reload } = useSession();
  const [step, setStep] = useState(0);
  const [personal, setPersonal] = useState<PersonalData>({ name: '', birthDate: null, sex: null, region: '' });
  const [identity, setIdentity] = useState<File | null>(null);
  const [account, setAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [consent, setConsent] = useState(false);
  const [truthful, setTruthful] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const last = step === STEPS.length - 1;
  const ready = [!!(personal.name.trim() && personal.birthDate && personal.sex && personal.region), !!identity, consent && truthful][step];

  /** Новый файл — прежний отказ к нему не относится. */
  const pickIdentity = (file: File) => {
    setIdentity(file);
    setErrors((e) => ({ ...e, identity: '' }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    if (!last) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const user = toUser(await signup({ as, personal, identity, account, consent, truthful }));
      await reload();
      router.push(afterSignIn(user, null));
    } catch (e) {
      const err = e as AccessError;
      const fields = err.fields ?? {};
      const known = Object.keys(fields).length > 0;
      setErrors(known ? fields : { form: err.message });
      if (known) setStep(stepOf(fields));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="register-form" data-as={as}>
      <div className="mb-2">
        <Stepper steps={STEPS} current={step} onPick={setStep} testId="register-steps" />
      </div>
      {step === 0 && <PersonalFields as={as} value={personal} onChange={setPersonal} errors={errors} />}
      {step === 1 && <IdentityField file={identity} onPick={pickIdentity} error={errors.identity} />}
      {last && (
        <>
          <AccountFields value={account} onChange={setAccount} errors={errors} />
          <Tick on={consent} onChange={setConsent} error={errors.consent} testId="register-consent">
            Согласен на обработку персональных данных
          </Tick>
          <Tick on={truthful} onChange={setTruthful} error={errors.truthful} testId="register-truthful">
            Подтверждаю, что указанные данные достоверны
          </Tick>
        </>
      )}
      {errors.form && (
        <div role="alert" className="text-center text-xs text-red-600" data-testid="register-error">
          {errors.form}
        </div>
      )}
      <Button type="submit" variant="primary" className="mt-2 h-12 w-full text-[15px]" isDisabled={busy || !ready} data-testid="register-submit">
        {busy ? 'Регистрируем…' : last ? 'Зарегистрироваться' : 'Далее'}
      </Button>
    </form>
  );
}

/** Новой вкладкой: введённое и выбранный файл живут на этой странице. */
export const PrivacyLink = () => (
  <a href="/privacy" target="_blank" rel="noopener" className="text-[14px] text-neutral-700 underline decoration-1 underline-offset-4 hover:text-sky-950" data-testid="privacy-link">
    Политика конфиденциальности
  </a>
);
