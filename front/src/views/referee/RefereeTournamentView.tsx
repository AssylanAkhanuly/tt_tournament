'use client';

/* Турнир в кабинете судьи — `/referee/tournaments/<id>` ✳ (30.10.2026):
   баннер с заявкой и список параметров ✳ (27.12.2026) — составов (спортсменов и других судей) судья
   не видит, сервер их ему и не отдаёт. Сайдбар — меню кабинета судьи с выбранным
   «Календарём» ✳ (17.12.2026, просьба владельца продукта: пустое меню после
   сайдбара тремя блоками выглядело пропавшим сайдбаром), как у тренера.

   ✳ (27.12.2026, просьба владельца продукта) Судья стола видит здесь вкладки «Сведения» и «Мой стол»; должность бригады
   уводит на её рабочую страницу ещё на сервере. Турнир (опубликованная версия) и заявка приходят со страницей
   (`server/tournaments/refereePage`), поэтому «Подать заявку» не сменяется на «Назначен» на глазах. */

import { Spinner } from '@heroui/react';

import { useRefereePage, type RefereePageData } from '@/entities/tournament';
import { ApplicationPanel, refereeIntake } from '@/features/referee-application';
import { MyTable } from '@/widgets/referee-home';
import { sectionLabel, TournamentOverview, WithEvents } from '@/widgets/tournament-board';

import { RefereeShell } from './RefereeShell';
import { useTournamentTabs } from './useTournamentTabs';

export function RefereeTournamentView({ id, page }: { id: string; page: RefereePageData | null }) {
  const { tabs } = useTournamentTabs(id, page?.roles);
  const { tournament, application } = useRefereePage(id, page);
  const t = tournament.data;

  return (
    <RefereeShell active="Календарь" bleed sections={tabs} section={sectionLabel('info')}>
      {tournament.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">
          {tournament.error}
        </p>
      ) : t ? (
        // С `bleed` рабочая область не прокручивается сама — прокрутка здесь.
        <WithEvents t={t}>
          <div className="h-full overflow-y-auto">
            <TournamentOverview t={t} action={<ApplicationPanel tournament={t} initial={application} />} extra={[['Приём судей', refereeIntake(t)]]} />
          </div>
        </WithEvents>
      ) : (
        <Spinner className="m-auto self-center" />
      )}
    </RefereeShell>
  );
}

export function RefereeMyTableView({ id, page }: { id: string; page: RefereePageData | null }) {
  const { tabs } = useTournamentTabs(id, page?.roles);
  return (
    <RefereeShell active="Календарь" bleed sections={tabs} section={sectionLabel('my-table')}>
      <MyTable tournamentId={id} />
    </RefereeShell>
  );
}
