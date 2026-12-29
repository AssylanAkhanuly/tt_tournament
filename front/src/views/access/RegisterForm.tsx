'use client';

/* Регистрация по шагам ✳ (20.12.2026, просьба владельца продукта; ACCESS.md «Регистрация спортсмена»; ✳ 21.12.2026 — и судьи,
   те же шаги):
   данные о себе → документ → вход и две отметки — согласие на обработку данных и достоверность. Шаг проверяется на месте по «Далее» ✳ 21.12.2026
   (`registerChecks.ts`), после первой попытки — при каждой правке; сервер проверяет всё ещё раз в конце, его ошибка
   возвращает на шаг, где её поле. После — сразу в кабинет, с полосой «профиль не подтверждён». */

import { Button } from '@heroui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { checkAccountTaken, signup, signupTeam, type AccessError, type NewAccount, type PersonalData, type SignupAs } from '@/entities/access';
import { afterSignIn, toUser, useSession } from '@/entities/session';
import { IdentityField, PersonalFields, Tick } from '@/features/player-registration';
import { Stepper } from '@/shared/ui/Stepper';

import { AccountFields, EMPTY_ACCOUNT } from './AccountFields';
import { checkStep } from './registerChecks';

/** Короткие шаги, по несколько полей ✳ 21.12.2026 (просьба владельца продукта: «не одной длинной формой»). */
const STEPS = ['ФИО', 'Данные', 'Документ', 'Вход', 'Согласие'];
/** Поля шагов, как их называет сервер; остальные — на последнем. */
const STEP_FIELDS = [['name'], ['birth_date', 'sex', 'region'], ['identity'], ['email', 'phone', 'password', 'confirm_password']];
const stepOf = (fields: Record<string, string>) => {
  const i = STEP_FIELDS.findIndex((names) => names.some((n) => fields[n]));
  return i < 0 ? STEPS.length - 1 : i;
};
/** Какие шаги проходит роль: представителю команды данные о себе и документ не нужны ✳ 29.12.2026. */
const STEPS_OF: Record<SignupAs, number[]> = { player: [0, 1, 2, 3, 4], referee: [0, 1, 2, 3, 4], team: [0, 3, 4] };

export function RegisterForm({ as }: { as: SignupAs }) {
  const router = useRouter();
  const { reload } = useSession();
  const steps = STEPS_OF[as];
  const [picked, setStep] = useState(0);
  // Роль сменили на шаге, которого у неё нет, — на ближайший следующий.
  const step = steps.find((s) => s >= picked) ?? steps[steps.length - 1];
  const [personal, setPersonal] = useState<PersonalData>({ lastName: '', firstName: '', middleName: '', birthDate: null, sex: null, region: '' });
  const [identity, setIdentity] = useState<File | null>(null);
  const [account, setAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [consent, setConsent] = useState(false);
  const [truthful, setTruthful] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  /** Шаги, где уже нажимали «Далее»: дальше ошибки этих шагов обновляются при каждой правке. */
  const [tried, setTried] = useState<Set<number>>(new Set());

  const last = step === STEPS.length - 1;
  const today = new Date().toLocaleDateString('sv-SE');
  const local = checkStep(step, { personal, identity, account, consent, truthful: truthful || as === 'team' }, today);
  // Ошибка сервера держится до правки; свои — только после попытки уйти с шага.
  const shown = tried.has(step) ? { ...errors, ...local } : errors;

  /** Новый файл — прежний отказ к нему не относится. */
  const pickIdentity = (file: File) => {
    setIdentity(file);
    setErrors((e) => ({ ...e, identity: '' }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (Object.keys(local).length) {
      setTried(new Set(tried).add(step));
      return;
    }
    if (step === 3) {
      // Почта или телефон заняты — сказать сейчас, а не после согласия; ведёт войти в свою учётку.
      setBusy(true);
      const taken = await checkAccountTaken(account).catch(() => ({}) as Record<string, string[]>);
      setBusy(false);
      const fields = Object.fromEntries(Object.entries(taken).map(([k, v]) => [k, v[0]]));
      if (Object.keys(fields).length) {
        setErrors(fields);
        return;
      }
    }
    if (!last) {
      setStep(steps[steps.indexOf(step) + 1]);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const user = toUser(await (as === 'team' ? signupTeam({ personal, account, consent }) : signup({ as, personal, identity, account, consent, truthful })));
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
        <Stepper steps={steps.map((s) => STEPS[s])} current={steps.indexOf(step)} onPick={(i) => setStep(steps[i])} testId="register-steps" />
      </div>
      {step < 2 && <PersonalFields as={as === 'team' ? 'player' : as} part={step === 0 ? 'name' : 'about'} value={personal} onChange={setPersonal} errors={shown} />}
      {step === 2 && <IdentityField file={identity} onPick={pickIdentity} error={shown.identity} />}
      {step === 3 && <AccountFields value={account} onChange={setAccount} errors={shown} />}
      {step === 3 && [shown.email, shown.phone].some((t) => t?.includes('уже есть')) && (
        // Учётка уже есть ✳ 21.12.2026: вторую не заводят — входят в свою, роль добавляется в кабинете («+ Добавить роль»).
        <Link href="/login" className="self-start text-[0.875rem] font-semibold text-(--accent) underline decoration-1 underline-offset-4" data-testid="register-sign-in-instead">
          Войти в аккаунт
        </Link>
      )}
      {last && (
        <>
          <Tick on={consent} onChange={setConsent} error={shown.consent} testId="register-consent">
            Согласен на обработку персональных данных
          </Tick>
          {as !== 'team' && (
            <Tick on={truthful} onChange={setTruthful} error={shown.truthful} testId="register-truthful">
              Подтверждаю, что указанные данные достоверны
            </Tick>
          )}
        </>
      )}
      {shown.form && (
        <div role="alert" className="text-center text-xs text-red-600" data-testid="register-error">
          {shown.form}
        </div>
      )}
      <Button type="submit" variant="primary" className="mt-2 h-12 w-full text-[0.9375rem]" isDisabled={busy} data-testid="register-submit">
        {busy ? 'Регистрируем…' : last ? 'Зарегистрироваться' : 'Далее'}
      </Button>
    </form>
  );
}

/** Новой вкладкой: введённое и выбранный файл живут на этой странице. */
export const PrivacyLink = () => (
  <a href="/privacy" target="_blank" rel="noopener" className="text-[0.875rem] text-neutral-700 underline decoration-1 underline-offset-4 hover:text-sky-950" data-testid="privacy-link">
    Политика конфиденциальности
  </a>
);
