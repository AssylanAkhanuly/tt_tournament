'use client';

/* Регистрация спортсмена (`/register`, flows/00 Э0.5) и судьи (`/register/referee`, Э0.7) ✳ (30.11.2026;
   ACCESS.md «Регистрация»). Та же титульная страница, что вход (`AuthScreen`); у судьи своя окраска
   формы (`judge`) — формы похожи, и цвет говорит, какую открыли, раньше заголовка.

   По флоу три шага — ИИН, код из SMS, анкета, и пароля нет. Smart Bridge не подключён (QUESTIONS 19),
   поэтому до него — ФИО руками, почта и пароль, как у остальных учёток (временно, ТЗ §2). Согласие на
   обработку персональных данных — отдельной строкой; второго согласия (на запрос в Smart Bridge) нет,
   как нет и запроса. Судье — регион постоянного учёта (Э0.7). После регистрации — сразу в кабинет. */

import { Button, Checkbox, Label } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { fetchSignupRegions, signup, type AccessError, type NewAccount, type SignupAs } from '@/entities/access';
import { afterSignIn, toUser, useSession } from '@/entities/session';
import { AuthScreen, FullScreen, TextInput } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { Picker } from '@/shared/ui/Picker';

import { AccountFields, EMPTY_ACCOUNT, FieldError } from './AccountFields';

export function RegisterView({ as }: { as: SignupAs }) {
  const router = useRouter();
  const { reload } = useSession();
  const referee = as === 'referee';
  const regions = useLoad(() => (referee ? fetchSignupRegions() : Promise.resolve([])), as);
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [account, setAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const user = toUser(await signup(as, { ...account, name, region, consent }));
      await reload();
      router.push(afterSignIn(user, null));
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  }

  return (
    <FullScreen>
      <AuthScreen judge={referee}>
        <div className="mb-6 text-center text-2xl font-semibold tracking-tight" data-testid="register-title">
          {referee ? 'Регистрация судьи' : 'Регистрация спортсмена'}
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="register-form" data-as={as}>
          <TextInput label="Фамилия, имя, отчество" autoComplete="name" value={name} onChange={setName} bad={!!errors.name} />
          <FieldError text={errors.name} testId="error-name" />
          <AccountFields value={account} onChange={setAccount} errors={errors} />
          {referee && (
            <>
              <Picker
                label="Регион"
                showLabel
                search
                testId="register-region"
                value={region || null}
                options={(regions.data ?? []).map((r) => ({ id: r, label: r }))}
                onChange={setRegion}
              />
              <FieldError text={errors.region} testId="error-region" />
            </>
          )}
          <Checkbox isSelected={consent} onChange={setConsent} data-testid="register-consent">
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <Label className="text-[13px]">Согласен на обработку персональных данных</Label>
            </Checkbox.Content>
          </Checkbox>
          <FieldError text={errors.consent} testId="error-consent" />
          {errors.form && (
            <div role="alert" className="text-center text-xs text-red-600" data-testid="register-error">
              {errors.form}
            </div>
          )}
          <Button
            type="submit"
            variant="primary"
            className="mt-1 w-full rounded-xl"
            isDisabled={busy || !consent}
            data-testid="register-submit"
          >
            {busy ? 'Регистрируем…' : referee ? 'Зарегистрироваться судьёй' : 'Зарегистрироваться'}
          </Button>
          <Button variant="ghost" className="w-full rounded-xl" onPress={() => router.push('/login')}>
            Войти
          </Button>
        </form>
      </AuthScreen>
    </FullScreen>
  );
}
