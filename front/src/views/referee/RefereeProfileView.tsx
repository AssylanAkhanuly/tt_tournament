'use client';

/* Своя карточка судьи ✳ (30.11.2026, flows/00j Э0.8) — пункт «Профиль» в меню человека кабинета судьи,
   как у спортсмена. Вид — тот же `RefereeProfile`, что администратор и председатель ГСК видят на
   `/people/<id>`: шапка, показатели (турниров, главным судьёй, матчей судьёй стола, последний турнир) и
   «История судейства»; строка ведёт на страницу турнира кабинета судьи. На шапке — «Изменить данные»:
   `/referee/data`, фото и контакты (`MyDataBoard`, общий со спортсменом).

   В профиле ✳ (07.12.2026) — свой рейтинг судьи: место в шапке, показатели, «Динамика рейтинга», журнал начислений.
   Справа ✳ (08.12.2026) — четыре плитки-показателя: «Аттестация» и «Документы» (свои страницы), «Журнал начислений» и
   «История судейства» (окна). Очереди дел из флоу Э0.8 здесь нет. */

import { Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { ClipboardCheck, FileText, PenLine } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { CLEARANCE_LABEL, useMyAttestation } from '@/entities/attestation';
import { RatingLinesTable, ratingYears, useMyReferee, useRefereeRatingCard } from '@/entities/referee';
import { useSession } from '@/entities/session';
import { tournamentHref, useRefereeProfile } from '@/entities/tournament';
import { HeroLink } from '@/shared/ui/HeroLink';
import { MyDataBoard } from '@/widgets/my-data';
import { MyDocumentsBoard } from '@/widgets/referees';
import { IndicatorTile, RefereeHistory, RefereeProfile, SegmentBar, TickArc, type IndicatorTone } from '@/widgets/national';

import { MyRegistration } from '@/widgets/registration';
import { REFEREE_PROFILE, RefereeShell } from './RefereeShell';
import { MVP } from '@/shared/config/mvp';

const REFEREE_DATA = '/referee/data';
const REFEREE_DOCUMENTS = '/referee/documents';
const REFEREE_JOURNAL = '/referee/journal';
const REFEREE_HISTORY = '/referee/history';
const REFEREE_ATTESTATION = '/referee/attestation';

const DAY = 86_400_000;

/** Плитки своего профиля ✳ (08.12.2026, просьба владельца продукта: «прямоугольные показатели, все четыре»):
    «Аттестация» — дней допуска (цветом состояния) и попыток, ведёт на страницу аттестации; «Документы» — сколько подано
    и сколько ждёт решения, ведёт на страницу документов. Аттестацию сервер отдаёт только судье реестра — иначе плитки нет. */
function useTiles() {
  const router = useRouter();
  const att = useMyAttestation();
  const docs = useMyReferee();
  const [today] = useState(() => Date.now());
  let attestation = null;
  if (att.data) {
    const { state, validUntil } = att.data.clearance;
    const days = validUntil && state !== 'expired' ? Math.max(0, Math.ceil((Date.parse(validUntil.slice(0, 10)) - today) / DAY)) : null;
    const tone: IndicatorTone = state === 'valid' ? 'ok' : state === 'expiring' ? 'soon' : state === 'expired' ? 'bad' : 'plain';
    const share = days !== null ? days / (att.data.settings.validityMonths * 30.4) : 0;
    const arc = { ok: 'stroke-emerald-400', soon: 'stroke-amber-400', bad: 'stroke-qtt-coral', plain: 'stroke-neutral-300' }[tone];
    attestation = (
      <IndicatorTile
        icon={<ClipboardCheck size={16} />}
        label="Аттестация"
        value={days !== null ? days : CLEARANCE_LABEL[state]}
        unit={days !== null ? 'дн. допуска' : undefined}
        tone={tone}
        aside={
          <>
            попыток <span data-testid="profile-attestation-attempts">{att.data.attemptsLeft}</span>
          </>
        }
        visual={<TickArc share={share} on={arc} />}
        onPress={() => router.push(REFEREE_ATTESTATION)}
        testId="profile-attestation"
        data={{ 'data-status': state }}
      />
    );
  }
  const list = docs.data?.documents ?? [];
  const count = (st: string) => list.filter((x) => x.status === st).length;
  const documents = (
    <IndicatorTile
      icon={<FileText size={16} />}
      label="Документы"
      value={list.length}
      unit="подано"
      visual={
        <SegmentBar
          parts={[
            { label: 'приняты', value: count('accepted'), color: 'bg-emerald-500' },
            { label: 'на проверке', value: count('submitted'), color: 'bg-amber-400' },
            { label: 'черновики', value: count('draft'), color: 'bg-neutral-300' },
            { label: 'отклонены', value: count('rejected'), color: 'bg-qtt-coral' },
          ]}
        />
      }
      onPress={() => router.push(REFEREE_DOCUMENTS)}
      testId="profile-section-documents"
    />
  );
  // В MVP аттестация и документы скрыты ✳ 21.12.2026 (`shared/config/mvp.ts`).
  return { attestation: MVP ? null : attestation, documents: MVP ? null : documents, journalHref: REFEREE_JOURNAL, historyHref: REFEREE_HISTORY };
}

export function RefereeProfileView() {
  const { user } = useSession();
  const tiles = useTiles();
  return (
    <RefereeShell active="Профиль" bleed>
      {!user ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <RefereeProfile
          userId={user.id}
          tournamentHref={(id) => tournamentHref('referee', id)}
          dialogs
          tiles={tiles}
          actions={
            <HeroLink href={REFEREE_DATA} icon={<PenLine size={16} />} testId="profile-edit-data">
              Изменить данные
            </HeroLink>
          }
        />
      )}
    </RefereeShell>
  );
}

export function RefereeDataView() {
  const router = useRouter();
  return (
    <RefereeShell active="" bleed title="Изменение данных" back={{ label: 'Профиль', onPress: () => router.push(REFEREE_PROFILE) }}>
      <MyDataBoard />
    </RefereeShell>
  );
}

/** «Документы» кабинета судьи ✳ (30.11.2026, flows/00j Э0.8, Э0.11): удостоверение (S2), семинары (S3), награды и работа в
    коллегии (S4); решает председатель ГСК. Своя страница ✳ (08.12.2026, просьба владельца продукта): сюда ведёт кнопка
    «Документы» в профиле и пункт меню. */
export function RefereeDocumentsView() {
  return (
    <RefereeShell active="Документы" bleed>
      <MyDocumentsBoard embedded />
    </RefereeShell>
  );
}

/** «Журнал начислений» своей страницей ✳ (08.12.2026, просьба владельца продукта: «таблицы — отдельными страницами, как
    документы»; пункт меню): строки рейтинга судьи за год, год — переключателем. */
export function RefereeJournalView() {
  const { user } = useSession();
  const years = ratingYears();
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const card = useRefereeRatingCard(user?.id ?? '', year);
  return (
    <RefereeShell active="Журнал начислений" bleed>
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4 ">
        {years.length > 1 && (
          <ToggleButtonGroup
            size="sm"
            aria-label="Год"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[String(year)]}
            onSelectionChange={(keys) => {
              const v = [...keys][0];
              if (v) setYear(Number(v));
            }}
            className="self-start"
          >
            {years.map((y) => (
              <ToggleButton key={y} id={String(y)}>
                {y}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
        <section className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white" data-testid="referee-rating-journal">
          {card.data ? <RatingLinesTable lines={card.data.lines} /> : <Spinner className="m-6" />}
        </section>
      </div>
    </RefereeShell>
  );
}

/** «История судейства» своей страницей ✳ (08.12.2026): турниры, где человек судил; строка — страница турнира. */
export function RefereeHistoryView() {
  const { user } = useSession();
  const profile = useRefereeProfile(user?.id ?? '');
  return (
    <RefereeShell active="История судейства" bleed>
      <div className="h-full min-h-0 overflow-y-auto p-4 ">
        {profile.data ? <RefereeHistory profile={profile.data} tournamentHref={(id) => tournamentHref('referee', id)} /> : <Spinner className="m-6" />}
      </div>
    </RefereeShell>
  );
}

/** Своя регистрация судьи ✳ 21.12.2026: на проверке, подтверждена или что исправить — как у спортсмена. */
export function RefereeRegistrationView() {
  const router = useRouter();
  return (
    <RefereeShell active="" title="Регистрация" back={{ label: 'Профиль', onPress: () => router.push(REFEREE_PROFILE) }}>
      <MyRegistration as="referee" />
    </RefereeShell>
  );
}
