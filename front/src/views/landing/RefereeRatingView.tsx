'use client';

/* Рейтинг судей на сайте — `/rating/referees` ✳ (12.12.2026, просьба владельца продукта; ROLES.md «Посетитель без
   входа», REFEREES.md «Рейтинг судей»). Карточками, как рейтинг спортсменов: место, судья, регион, категория и
   итог за год. Слагаемых S1…S4,
   журнала и карточки здесь нет: в них штрафы и документы, их видят судьи и комиссия в кабинетах. */

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { pointsText } from '@/entities/referee';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { placeholderFigure } from '@/shared/lib/figure';
import { Picker } from '@/shared/ui/Picker';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';
import { TableTools } from '@/shared/ui/TableTools';
import { SITE_CARDS } from '@/widgets/rating';

export type PublicReferee = { id: string; name: string; avatar: string | null; region: string; category: string | null; total: number; place: number | null };

const ALL = 'Все регионы';

/** Порядок — по месту; без места (не в зачёте, п. 6.3 Положения) — ниже, по итогу. Колонка нужна общей таблице для порядка. */
const ORDER: DataColumn<PublicReferee>[] = [{ id: 'place', label: 'Место', sortValue: (r) => r.place ?? 10_000 - r.total / 1000, render: (r) => r.place }];

function Card({ r }: { r: PublicReferee }) {
  const [surname = '', ...rest] = r.name.trim().split(/\s+/);
  return (
    <PlayerCard
      figure={r.avatar ? <PlayerFigure src={r.avatar} photo /> : <PlayerFigure src={placeholderFigure(r.id)} />}
      place={r.place}
      placeTestId="public-referee-place"
      surname={surname}
      rest={rest.join(' ')}
      region={r.region}
      facts={[
        { label: 'Рейтинг', value: pointsText(r.total), testId: 'public-referee-total' },
        { label: 'Категория', value: r.category?.replace(/^Судья\s+/i, '') ?? '—' },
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
      filters={<TableTools place="filters" groups={[{ label: 'Регион', items: [ALL, ...regions], active: region, onPick: setRegion }]} />}
      actions={
        years.length > 1 && (
          <Picker label="Год" value={String(year)} options={years.map((y) => ({ id: String(y), label: String(y) }))} onChange={(y) => router.push('/rating/referees?year=' + y)} className="w-28" testId="public-referees-year" />
        )
      }
    />
  );
}
