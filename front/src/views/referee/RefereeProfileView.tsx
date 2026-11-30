'use client';

/* Своя карточка судьи ✳ (30.11.2026, flows/00j Э0.8) — пункт «Профиль» в меню человека кабинета судьи,
   как у спортсмена. Вид — тот же `RefereeProfile`, что администратор и председатель ГСК видят на
   `/people/<id>`: шапка, показатели (турниров, главным судьёй, матчей судьёй стола, последний турнир) и
   «История судейства»; строка ведёт на страницу турнира кабинета судьи. На шапке — «Изменить данные»:
   `/referee/data`, фото и контакты (`MyDataBoard`, общий со спортсменом).

   Чего здесь нет (флоу Э0.8): очереди дел, категории в реестре и срока аттестации, рейтинга судьи — этих
   данных в системе нет, рейтинг и аттестация ждут QUESTIONS 15.2–15.3. */

import { Spinner } from '@heroui/react';
import { PenLine } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { useSession } from '@/entities/session';
import { tournamentHref } from '@/entities/tournament';
import { HeroLink } from '@/shared/ui/HeroLink';
import { MyDataBoard } from '@/widgets/my-data';
import { MyDocumentsBoard } from '@/widgets/referees';
import { RefereeProfile } from '@/widgets/national';

import { REFEREE_PROFILE, RefereeShell } from './RefereeShell';

const REFEREE_DATA = '/referee/data';

export function RefereeProfileView() {
  const { user } = useSession();
  return (
    <RefereeShell active="Профиль" bleed>
      {!user ? (
        <Spinner className="m-auto" />
      ) : (
        <RefereeProfile
          userId={user.id}
          tournamentHref={(id) => tournamentHref('referee', id)}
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

/** «Документы» кабинета судьи ✳ (30.11.2026, flows/00j Э0.8, Э0.11): своя строка реестра и документы. */
export function RefereeDocumentsView() {
  return (
    <RefereeShell active="Документы" bleed>
      <MyDocumentsBoard />
    </RefereeShell>
  );
}
