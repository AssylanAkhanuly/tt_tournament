'use client';

/* Вторая роль своей учётке ✳ (21.12.2026, просьба владельца продукта: «зарегистрироваться и судьёй, и спортсменом»; ACCESS.md
   «Регистрация»; страница — `AddRoleView`, в кабинете). Учётка та же: данные и документ — из прежней регистрации, судье — регион Казахстана. Регистрации нет
   (учётка по приглашению) — данные и документ здесь же, как при регистрации. После — в кабинет новой роли. */

import { Button, Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { addRole, splitName, useMyRegistration, useSignupRegions, type AccessError, type PersonalData, type SignupAs } from '@/entities/access';
import { useSession } from '@/entities/session';
import { IdentityField, PersonalFields, Tick } from '@/features/player-registration';
import { FieldError } from '@/shared/ui/FieldError';
import { Picker } from '@/shared/ui/Picker';

import { checkStep } from './registerChecks';

export function AddRoleForm({ as }: { as: SignupAs }) {
  const router = useRouter();
  const { user, reload } = useSession();
  const mine = useMyRegistration();
  const regions = useSignupRegions('referee');
  const [region, setRegion] = useState('');
  const [personal, setPersonal] = useState<PersonalData>({ ...splitName(user?.name ?? ''), birthDate: null, sex: null, region: '' });
  const [identity, setIdentity] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [truthful, setTruthful] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  if (mine.error) return <p className="m-0 text-center text-[0.8125rem] text-red-600">{mine.error}</p>;
  if (!mine.data) return <Spinner className="mx-auto" />;
  const reg = mine.data.registration;
  // Регион судьи — из регистрации, если он в Казахстане; иначе выбирают.
  const regionValue = region || (reg && regions.data?.includes(reg.region) ? reg.region : '');
  const today = new Date().toLocaleDateString('sv-SE');

  const local: Record<string, string> = {};
  if (reg) {
    if (as === 'referee' && !regionValue) local.region = 'Выберите регион Казахстана.';
  } else {
    const d = { personal, identity, account: { email: '', phone: '', password: '', confirmPassword: '' }, consent, truthful };
    Object.assign(local, checkStep(1, d, today), checkStep(2, d, today));
    if (!truthful) local.truthful = 'Подтвердите, что данные достоверны.';
  }
  if (!consent) local.consent = 'Нужно согласие на обработку персональных данных.';
  const shown = tried ? { ...errors, ...local } : errors;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (Object.keys(local).length) {
      setTried(true);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await addRole({ as, region: reg ? (as === 'referee' ? regionValue : '') : personal.region, personal: reg ? null : personal, identity, consent, truthful });
      await reload();
      router.push(as === 'referee' ? '/referee' : '/player');
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="add-role-form" data-as={as} data-registered={reg ? 'yes' : 'no'}>
      <div className="mb-1 rounded-2xl border border-neutral-200 px-4 py-3" data-testid="add-role-account">
        <div className="truncate text-[0.9375rem] font-semibold text-sky-950">{user?.name}</div>
        <div className="truncate text-[0.8125rem] text-neutral-500">{user?.email}</div>
      </div>
      {reg && as === 'referee' && (
        <>
          <Picker
            label="Регион"
            showLabel
            search
            testId="add-role-region"
            value={regionValue || null}
            options={(regions.data ?? []).map((r) => ({ id: r, label: r }))}
            onChange={setRegion}
          />
          <FieldError text={shown.region} testId="error-region" />
        </>
      )}
      {!reg && (
        <>
          <PersonalFields as={as} part="about" value={personal} onChange={setPersonal} errors={shown} />
          <IdentityField file={identity} onPick={setIdentity} error={shown.identity} />
        </>
      )}
      <Tick on={consent} onChange={setConsent} error={shown.consent} testId="register-consent">
        Согласен на обработку персональных данных
      </Tick>
      {!reg && (
        <Tick on={truthful} onChange={setTruthful} error={shown.truthful} testId="register-truthful">
          Подтверждаю, что указанные данные достоверны
        </Tick>
      )}
      {shown.form && (
        <div role="alert" className="text-center text-xs text-red-600" data-testid="register-error">
          {shown.form}
        </div>
      )}
      {shown.as && <FieldError text={shown.as} testId="error-as" />}
      <Button type="submit" variant="primary" className="mt-2 h-12 w-full text-[0.9375rem]" isDisabled={busy} data-testid="add-role-submit">
        {busy ? 'Добавляем…' : as === 'referee' ? 'Стать судьёй' : 'Стать спортсменом'}
      </Button>
    </form>
  );
}
