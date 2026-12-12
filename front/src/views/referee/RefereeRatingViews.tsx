'use client';

/* Рейтинг судей в кабинете судьи ✳ (07.12.2026; TZ.md §7.2 «Рейтинг судей открыт судьям: рейтинг-лист всех судей
   и карточка любого из них»; flows/00j Э0.8; REFEREES.md «Рейтинг судей»):
   - `/referee/rating` — рейтинг-лист за год (тот же `RefereeRatingTable`, что у председателя ГСК);
   - `/referee/rating/<id>` — карточка рейтинга судьи: место, R, S1…S4 и журнал начислений; контактов и
     документов в ней нет — только рейтинговое (их видят владелец и комиссия). */

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ratingYears, useRefereeRating } from '@/entities/referee';
import { AttestationOverview, AttestationResult, AttestationTest } from '@/widgets/attestation';
import { RefereeRatingPanel, RefereeRatingTable } from '@/widgets/referees';

import { RefereeShell } from './RefereeShell';

const LIST = '/referee/rating';

export function RefereeRatingListView() {
  const router = useRouter();
  const years = ratingYears();
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const rating = useRefereeRating(year);
  return (
    <RefereeShell active="Рейтинг судей" bleed>
      <RefereeRatingTable
        rows={rating.data?.rows ?? []}
        loading={!rating.data && !rating.error}
        error={rating.error}
        year={year}
        years={years}
        onYear={setYear}
        onOpen={(id) => router.push(LIST + '/' + id)}
      />
    </RefereeShell>
  );
}

export function RefereeRatingCardView({ id }: { id: string }) {
  const router = useRouter();
  const years = ratingYears();
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  return (
    <RefereeShell active="Рейтинг судей" back={{ label: 'Рейтинг судей', onPress: () => router.push(LIST) }} title="Рейтинг судьи">
      <RefereeRatingPanel id={id} year={year} years={years} onYear={setYear} person />
    </RefereeShell>
  );
}

const ATTESTATION = '/referee/attestation';

/** «Аттестация» кабинета судьи ✳ (08.12.2026, flows/00j Э0.14): раздел меню; сюда же ведёт карточка «Аттестация» сбоку
    своего профиля. Попытка — своими страницами: тест `/referee/attestation/test`, итог `/referee/attestation/result`. */
export function RefereeAttestationView() {
  const router = useRouter();
  return (
    <RefereeShell active="Аттестация" bleed>
      <AttestationOverview onStart={() => router.push(ATTESTATION + '/test')} />
    </RefereeShell>
  );
}

/** Тест — во всё окно поверх кабинета; отмена «Перед началом» — к аттестации, завершён — к итогу. */
export function RefereeAttestationTestView() {
  const router = useRouter();
  return (
    <RefereeShell active="Аттестация" bleed>
      <AttestationTest onCancel={() => router.replace(ATTESTATION)} onFinished={() => router.replace(ATTESTATION + '/result')} />
    </RefereeShell>
  );
}

/** Итог последней попытки и разбор. */
export function RefereeAttestationResultView() {
  const router = useRouter();
  return (
    <RefereeShell active="Аттестация" bleed>
      <AttestationResult onBack={() => router.push(ATTESTATION)} />
    </RefereeShell>
  );
}
