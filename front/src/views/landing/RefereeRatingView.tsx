'use client';

/* Рейтинг судей на сайте — `/rating/referees` ✳ (12.12.2026, просьба владельца продукта; ROLES.md «Посетитель без
   входа», REFEREES.md «Рейтинг судей»). Карточками, как рейтинг спортсменов: место, судья, регион, категория и
   итог за год. Слагаемых S1…S4,
   журнала и карточки здесь нет: в них штрафы и документы, их видят судьи и комиссия в кабинетах. */

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { pointsText } from '@/entities/referee';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';
import { TableTools } from '@/shared/ui/TableTools';
import { SITE_CARDS } from '@/widgets/rating';
import { useSiteText } from '@/shared/i18n/Site';

export type PublicReferee = { id: string; name: string; avatar: string | null; region: string; category: string | null; total: number; place: number | null };

const ALL = 'Все регионы';

/** Порядок — по месту; без места (не в зачёте, п. 6.3 Положения) — ниже, по итогу. Колонка нужна общей таблице для порядка. */
const ORDER: DataColumn<PublicReferee>[] = [{ id: 'place', label: 'Место', sortValue: (r) => r.place ?? 10_000 - r.total / 1000, render: (r) => r.place }];

/** Нет снимка — буквы, а не контур игрока ✳ 31.12.2026: пола судьи в данных нет, и контур выходил случайным. */
function Initials({ name }: { name: string }) {
  return <span aria-hidden className="absolute inset-0 flex items-center justify-center text-[2.5rem] font-semibold tracking-[-0.03em] text-white" data-testid="public-referee-initials">{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>;
}

function Card({ r }: { r: PublicReferee }) {
  const tr = useSiteText();
  const [surname = '', ...rest] = r.name.trim().split(/\s+/);
  return (
    <PlayerCard
      figure={r.avatar ? <PlayerFigure src={r.avatar} photo /> : <Initials name={r.name} />}
      place={r.place}
      placeTestId="public-referee-place"
      surname={surname}
      rest={rest.join(' ')}
      region={tr(r.region)}
      facts={[
        { label: tr('Рейтинг', 'число'), value: pointsText(r.total), testId: 'public-referee-total' },
        { label: tr('Категория'), value: r.category?.replace(/^Судья\s+/i, '') ?? '—' },
      ]}
      site
      testId="public-referee-row"
      data={{ name: r.name }}
    />
  );
}

export function RefereeRatingView({ rows, year, years }: { rows: PublicReferee[]; year: number; years: number[] }) {
  const router = useRouter();
  const [region, setRegion] = useState(ALL);
  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')), [rows]);
  return (
    <DataTable
      site
      ariaLabel="Рейтинг судей"
      testId="public-referees"
      rows={rows.filter((r) => region === ALL || r.region === region)}
      columns={ORDER}
      pageSize={30}
      cards={(shown) => (
        <div className={SITE_CARDS} data-testid="public-referees-cards">
          {shown.map((r) => (
            <Card key={r.id} r={r} />
          ))}
        </div>
      )}
      getId={(r) => r.id}
      loading={false}
      error={null}
      empty="Никого не нашлось"
      search={{ placeholder: 'Фамилия', text: (r) => r.name, testId: 'public-referees-search' }}
      defaultSort={{ column: 'place', direction: 'ascending' }}
      // Год — в том же «Фильтре», что и регион ✳ 28.12.2026: полоса — как у остальных страниц сайта.
      filters={
        <TableTools
          place="filters"
          site
          groups={[
            { label: 'Регион', items: [ALL, ...regions], active: region, onPick: setRegion },
            ...(years.length > 1 ? [{ label: 'Год', items: years.map(String), active: String(year), onPick: (y: string) => router.push('/rating/referees?year=' + y) }] : []),
          ]}
        />
      }
    />
  );
}
