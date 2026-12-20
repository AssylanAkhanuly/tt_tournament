'use client';

/* Своя регистрация спортсмена (✳ 21.12.2026 — и судьи) ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена»): состояние и отправленные данные; у
   возвращённой — что исправить и форма с прежними значениями. Отправил — снова на проверке, правка закрыта. */

import { Button, Chip, Spinner } from '@heroui/react';
import { useState, type FormEvent } from 'react';

import { REGISTRATION_TONE, resubmitRegistration, splitName, useMyRegistration, type AccessError, type PersonalData, type Registration } from '@/entities/access';
import { useSession } from '@/entities/session';
import { IdentityField, PersonalFields, Tick } from '@/features/player-registration';

import { IdentityDocument, RegistrationFacts } from './RegistrationFacts';

const PANEL = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-shell-page p-5';

export function MyRegistration({ as = 'player' }: { as?: 'player' | 'referee' }) {
  const mine = useMyRegistration();
  const { reload } = useSession();
  if (mine.error) return <p className="m-0 p-6 text-[13px] text-red-600">{mine.error}</p>;
  if (!mine.data) return <Spinner className="m-auto self-center" />;
  const r = mine.data.registration;
  if (!r) return <p className="m-0 p-6 text-[14px] text-neutral-500" data-testid="registration-none">Регистрации нет</p>;
  return (
    <div className="h-full min-h-0 overflow-y-auto" data-testid="my-registration" data-status={r.status}>
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        <section className={PANEL}>
          <Chip size="sm" variant="soft" color={REGISTRATION_TONE[r.status]} className="mb-3 self-start" data-testid="registration-status">
            {r.statusLabel}
          </Chip>
          {r.comment && (
            <p className="m-0 mb-3 text-[14px] break-words whitespace-pre-wrap" data-testid="registration-comment">
              {r.comment}
            </p>
          )}
          {r.status === 'changes' ? (
            <FixForm
              as={as}
              r={r}
              onSent={() => {
                mine.reload();
                void reload();
              }}
            />
          ) : (
            <RegistrationFacts r={r} />
          )}
        </section>
        {r.status !== 'changes' && (
          <section className={PANEL}>
            <IdentityDocument r={r} />
          </section>
        )}
      </div>
    </div>
  );
}

function FixForm({ r, onSent, as }: { r: Registration; onSent: () => void; as: 'player' | 'referee' }) {
  const [personal, setPersonal] = useState<PersonalData>({ ...splitName(r.name), birthDate: r.birthDate, sex: r.sex, region: r.region });
  const [identity, setIdentity] = useState<File | null>(null);
  const [truthful, setTruthful] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const pickIdentity = (file: File) => {
    setIdentity(file);
    setErrors((e) => ({ ...e, identity: '' }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await resubmitRegistration(personal, identity, truthful);
      onSent();
    } catch (e) {
      const err = e as AccessError;
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="registration-fix">
      <PersonalFields as={as} value={personal} onChange={setPersonal} errors={errors} />
      <IdentityField file={identity} onPick={pickIdentity} error={errors.identity} current={{ url: r.fileUrl, pdf: r.filePdf }} />
      <Tick on={truthful} onChange={setTruthful} error={errors.truthful} testId="register-truthful">
        Подтверждаю, что указанные данные достоверны
      </Tick>
      {errors.form && (
        <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="registration-error">
          {errors.form}
        </p>
      )}
      <Button type="submit" variant="primary" className="self-end" isDisabled={busy || !truthful} data-testid="registration-resubmit">
        Отправить на проверку
      </Button>
    </form>
  );
}
