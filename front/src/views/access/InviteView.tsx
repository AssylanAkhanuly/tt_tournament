'use client';

/* Принятие приглашения (`/invite/<ссылка>`, flows/00 Э0.6) ✳ (30.11.2026; ACCESS.md «Приглашения»).
   Титульная страница, как вход. Сверху — что о человеке указали и куда зовут, на чтение: правка здесь
   превратила бы приглашение во вторую регистрацию. Ниже — как принять: вошедший принимает на свою
   учётку одной кнопкой; новый человек заводит вход (почта, телефон, пароль — ФИО из приглашения);
   у кого учётка уже есть — входит в неё. «Это не я» гасит ссылку.

   По флоу человек подтверждает себя ИИН и кодом из SMS; Smart Bridge не подключён (QUESTIONS 19), и
   до него доказательство одно — сама ссылка. Закрытое приглашение (срок вышел, принято, отозвано,
   «это не я») — одной строкой и «Войти». */

import { Button, Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';

import {
  acceptInvitation,
  declineInvitation,
  fetchInvitationCard,
  type AccessError,
  type InvitationState,
  type NewAccount,
} from '@/entities/access';
import { afterSignIn, toUser, useSession } from '@/entities/session';
import { AuthScreen, FullScreen, TextInput } from '@/shared/kit/app';
import { AuthTop } from '@/views/landing/court/AuthTop';
import { useLoad } from '@/shared/lib/useLoad';

import { FieldError } from '@/shared/ui/FieldError';

import { AccountFields, EMPTY_ACCOUNT } from './AccountFields';

const CLOSED: Record<Exclude<InvitationState, 'pending'>, string> = {
  expired: 'Срок приглашения вышел',
  accepted: 'Приглашение уже принято',
  declined: 'Приглашение закрыто',
  revoked: 'Приглашение отозвано',
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-[0.875rem]">
      <span className="text-neutral-500">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export function InviteView({ token }: { token: string }) {
  const router = useRouter();
  const { user, loading, reload, signOut } = useSession();
  const card = useLoad(() => fetchInvitationCard(token), token);
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [account, setAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [touched, setTouched] = useState(false);
  const [login, setLogin] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);

  // Почта и телефон из приглашения подставлены — человек их проверяет, а не набирает.
  const filled: NewAccount =
    touched || !card.data ? account : { ...account, email: card.data.email ?? '', phone: card.data.phone ?? '' };

  async function accept(how: Parameters<typeof acceptInvitation>[1]) {
    setBusy(true);
    setErrors({});
    try {
      const signedIn = toUser(await acceptInvitation(token, how));
      await reload();
      router.push(afterSignIn(signedIn, null));
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  }

  async function decline() {
    setBusy(true);
    try {
      await declineInvitation(token);
      setDeclined(true);
    } catch (e) {
      setErrors({ form: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (mode === 'register' ? accept({ mode: 'register', ...filled }) : accept({ mode: 'login', ...login }));
  };

  const state: InvitationState | null = declined ? 'declined' : (card.data?.state ?? null);

  return (
    <FullScreen>
      <AuthScreen header={<AuthTop />}>
        <div className="mb-5 text-center text-2xl font-semibold tracking-tight">Приглашение</div>
        {!card.data && !card.error ? (
          <Spinner className="mx-auto block" />
        ) : card.error || !card.data ? (
          <p className="text-center text-[0.875rem] text-neutral-600" data-testid="invite-missing">
            Приглашение не найдено
          </p>
        ) : (
          <div className="flex flex-col gap-4" data-testid="invite-page" data-state={state ?? ''}>
            <div className="divide-y divide-neutral-100 border-y border-neutral-100" data-testid="invite-card">
              <Row label="Кого">{card.data.name}</Row>
              <Row label="Роль">{card.data.roleTitle}</Row>
              {card.data.invitedBy && <Row label="Пригласил">{card.data.invitedBy}</Row>}
              {state === 'pending' && <Row label="Действует до">{new Date(card.data.expiresAt).toLocaleDateString('ru-RU')}</Row>}
            </div>

            {state !== 'pending' ? (
              <>
                <p className="m-0 text-center text-[0.875rem] font-medium" data-testid="invite-closed">
                  {CLOSED[state as Exclude<InvitationState, 'pending'>]}
                </p>
                <Button variant="primary" className="w-full rounded-xl" onPress={() => router.push('/login')}>
                  Войти
                </Button>
              </>
            ) : loading ? null : user ? (
              <>
                <Button
                  variant="primary"
                  className="w-full rounded-xl"
                  isDisabled={busy}
                  onPress={() => void accept({ mode: 'current' })}
                  data-testid="invite-accept-current"
                >
                  Принять как {user.name}
                </Button>
                <Button variant="ghost" className="w-full rounded-xl" onPress={() => void signOut()}>
                  Другая учётная запись
                </Button>
              </>
            ) : (
              <form onSubmit={submit} className="flex flex-col gap-3" data-testid="invite-form" data-mode={mode}>
                {mode === 'register' ? (
                  <AccountFields
                    value={filled}
                    onChange={(v) => {
                      setTouched(true);
                      setAccount(v);
                    }}
                    errors={errors}
                  />
                ) : (
                  <>
                    <TextInput label="Эл. почта" type="email" autoComplete="email" value={login.email} onChange={(email) => setLogin({ ...login, email })} />
                    <TextInput
                      label="Пароль"
                      type="password"
                      autoComplete="current-password"
                      value={login.password}
                      onChange={(password) => setLogin({ ...login, password })}
                    />
                  </>
                )}
                <FieldError text={errors.form} testId="invite-accept-error" />
                <Button type="submit" variant="primary" className="mt-1 w-full rounded-xl" isDisabled={busy} data-testid="invite-accept">
                  {mode === 'register' ? 'Принять приглашение' : 'Войти и принять'}
                </Button>
                <Button
                  variant="ghost"
                  className="w-full rounded-xl"
                  onPress={() => {
                    setErrors({});
                    setMode(mode === 'register' ? 'login' : 'register');
                  }}
                  data-testid="invite-mode"
                >
                  {mode === 'register' ? 'У меня есть учётная запись' : 'Новая учётная запись'}
                </Button>
              </form>
            )}

            {state === 'pending' && (
              <button
                type="button"
                onClick={() => void decline()}
                disabled={busy}
                className="self-center text-[0.78125rem] font-semibold text-neutral-500 hover:underline"
                data-testid="invite-decline"
              >
                Это не я
              </button>
            )}
          </div>
        )}
      </AuthScreen>
    </FullScreen>
  );
}
