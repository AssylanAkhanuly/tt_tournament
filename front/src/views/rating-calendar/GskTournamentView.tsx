'use client';

/* Страница турнира в кабинете председателя ГСК — `/gsk/tournaments/<id>/<раздел>`
   ✳ (30.10.2026). Разделы и содержимое — общие с администратором
   (`useTournamentPage`), оболочка — кабинета председателя (`RatingShell`).
   Не председателя уводим на вход; права всё равно проверяет сервер.

   В «Сведениях» внизу — то, что у турнира ведёт только председатель ✳
   (30.11.2026): «Возрастные категории» (правка после заведения, RATING.md 3.10)
   и, когда турнир учтён в рейтинге, «Изменения рейтинга в Excel». Это полоса
   его кабинета, а не общей страницы турнира: у администратора и главного судьи
   её нет. Категории и учёт берутся со страницы протокола (`protocols/<id>/`). */

import { Button } from '@heroui/react';
import { Download } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { protocolExportUrl, useProtocol } from '@/entities/rating';
import { useSession } from '@/entities/session';
import { tournamentHref } from '@/entities/tournament';
import { AgeCategoriesDialog } from '@/features/rating-admin';
import { downloadFile } from '@/shared/lib/download';
import { RatingShell } from '@/views/rating';
import { useTournamentPage, type ParamRow, type TournamentSectionId } from '@/widgets/tournament-board';

function ChairmanBar({ id }: { id: string }) {
  const protocol = useProtocol(id);
  // Внизу — только выгрузка изменений рейтинга, когда они есть; возрастные категории — в «Параметрах».
  if (!protocol.data?.applied) return null;
  return (
    <span className="flex items-center gap-2" data-testid="gsk-tournament-bar">
      {protocol.data.applied && (
        <Button variant="outline" className="rounded-xl" onPress={() => downloadFile(protocolExportUrl(id))} data-testid="protocol-export">
          <Download size={15} /> Изменения рейтинга в Excel
        </Button>
      )}
    </span>
  );
}

export function GskTournamentView({ id, section }: { id: string; section: TournamentSectionId }) {
  const router = useRouter();
  const { loading, isGskChairman } = useSession();
  // «Возрастные категории» — строкой в «Параметрах» на «Сведениях» ✳ (01.12.2026), а не кнопкой внизу.
  const protocol = useProtocol(id);
  const ages: ParamRow[] | undefined =
    isGskChairman && protocol.data
      ? [['Возрастные категории', <AgeCategoriesDialog key="ages" compact tournamentId={id} categories={protocol.data.ageCategories} onSaved={protocol.reload} />]]
      : undefined;
  const page = useTournamentPage({ id, section, cabinet: 'gsk', back: '/gsk/calendar', paramsExtra: ages });

  useEffect(() => {
    if (!loading && !isGskChairman) router.replace('/login?next=' + encodeURIComponent(tournamentHref('gsk', id, section)));
  }, [loading, isGskChairman, router, id, section]);

  return (
    // Слева всегда главное меню кабинета ✳ (01.12.2026, решение владельца продукта); разделы турнира — вкладками
    // сверху, виды раздела («Матчи», «День»…) — переключателем, как у главного судьи.
    <RatingShell
      active="Календарь"
      sections={page.nav.map(({ label, href, dot }) => ({ label, href, dot }))}
      section={page.active}
      sub={page.nav.find((n) => n.label === page.active)?.children}
      home={page.home}
      actions={isGskChairman && section === 'info' ? <ChairmanBar id={id} /> : undefined}
      bleed
    >
      {isGskChairman && page.body}
    </RatingShell>
  );
}
