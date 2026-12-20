'use client';

/* Регистрация спортсмена (`/register`, flows/00 Э0.5) и судьи (`/register/referee`, Э0.7) ✳ (30.11.2026;
   ACCESS.md «Регистрация»). Та же титульная страница, что вход (`AuthScreen`); у судьи своя окраска
   формы (`judge`) — формы похожи, и цвет говорит, какую открыли, раньше заголовка. Кто регистрируется — выбор
   «Спортсмен | Судья» над формой ✳ (13.12.2026, просьба владельца продукта: на входе одна ссылка «Регистрация»);
   `/register/referee` открывает её с выбранным судьёй — туда ведут «Стать судьёй» публичных страниц.

   По флоу три шага — ИИН, код из SMS, анкета, и пароля нет. Smart Bridge не подключён (QUESTIONS 19),
   поэтому до него — ФИО руками, почта и пароль, как у остальных учёток (временно, ТЗ §2). Согласие на
   обработку персональных данных — отдельной строкой; второго согласия (на запрос в Smart Bridge) нет,
   как нет и запроса. Судье — регион постоянного учёта (Э0.7). После регистрации — сразу в кабинет.

   Спортсмен ✳ (20.12.2026) регистрируется по шагам и с документом — `PlayerRegisterForm`; у судьи форма прежняя. */

import { Button, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { fetchSignupRegions, signupReferee, type AccessError, type NewAccount, type SignupAs } from '@/entities/access';
import { afterSignIn, toUser, useSession } from '@/entities/session';
import { Tick } from '@/features/player-registration';
import { AuthScreen, FullScreen, TextInput } from '@/shared/kit/app';
import { AuthTop } from '@/views/landing/court/AuthTop';
import { useLoad } from '@/shared/lib/useLoad';
import { FieldError } from '@/shared/ui/FieldError';
import { Picker } from '@/shared/ui/Picker';

import { AccountFields, EMPTY_ACCOUNT } from './AccountFields';
import { PlayerRegisterForm, PrivacyLink } from './PlayerRegisterForm';

export function RegisterView({ as: initial }: { as: SignupAs }) {
  const router = useRouter();
  const [as, setAs] = useState<SignupAs>(initial);
  return (
    <FullScreen>
      <AuthScreen judge={as === 'referee'} header={<AuthTop />}>
        <div className="mb-5 text-center text-2xl font-semibold tracking-tight" data-testid="register-title">
          Регистрация
        </div>
        <ToggleButtonGroup
          aria-label="Кто регистрируется"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[as]}
          onSelectionChange={(keys) => setAs([...keys][0] === 'referee' ? 'referee' : 'player')}
          className="mb-5 w-full [&>*]:flex-1 [&>*:not([data-selected])]:bg-white [&>[data-selected]]:bg-neutral-900 [&>[data-selected]]:text-white"
          data-testid="register-as"
        >
          <ToggleButton id="player" data-testid="register-as-player">
            Спортсмен
          </ToggleButton>
          <ToggleButton id="referee" data-testid="register-as-referee">
            Судья
          </ToggleButton>
        </ToggleButtonGroup>
        {as === 'referee' ? <RefereeRegisterForm /> : <PlayerRegisterForm />}
        <Button variant="ghost" className="mt-3 w-full rounded-xl" onPress={() => router.push('/login')}>
          Войти
        </Button>
      </AuthScreen>
    </FullScreen>
  );
}

function RefereeRegisterForm() {
  const router = useRouter();
  const { reload } = useSession();
  const regions = useLoad(fetchSignupRegions, 'signup-regions');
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
      const user = toUser(await signupReferee({ ...account, name, region, consent }));
      await reload();
      router.push(afterSignIn(user, null));
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="register-form" data-as="referee">
      <TextInput label="Фамилия, имя, отчество" autoComplete="name" value={name} onChange={setName} bad={!!errors.name} />
      <FieldError text={errors.name} testId="error-name" />
      <AccountFields value={account} onChange={setAccount} errors={errors} />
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
      <Tick on={consent} onChange={setConsent} error={errors.consent} testId="register-consent">
        Согласен на обработку персональных данных
      </Tick>
      {errors.form && (
        <div role="alert" className="text-center text-xs text-red-600" data-testid="register-error">
          {errors.form}
        </div>
      )}
      <Button type="submit" variant="primary" className="mt-1 w-full rounded-xl" isDisabled={busy || !consent} data-testid="register-submit">
        {busy ? 'Регистрируем…' : 'Зарегистрироваться судьёй'}
      </Button>
      <PrivacyLink />
    </form>
  );
}
