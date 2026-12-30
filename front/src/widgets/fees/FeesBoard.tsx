'use client';

/* «Спортсмены» ✳ (08.12.2026; карта ролей, роль 2, Э2.1 «оплачен · не оплачен · квитанция на проверке; фильтр: клуб ·
   регион · год»): все спортсмены и годовой взнос года — кто оплатил и кто нет. Платёж один — годовой взнос спортсмена
   (решение владельца продукта 09.12.2026); клубов и лиг здесь нет, клуб спортсмена — колонкой. Плитка «Взнос <год>» —
   сумма и основание окном (Э2.5); итоги по трём состояниям; строка — карточка взноса (Э2.2). Год — в адресе
   (`?year=`), его держит экран. */

import { Chip } from '@heroui/react';
import { Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';

import { dmy, STATUS_LABEL, STATUS_TONE, statusOf, tenge, useAthleteFees, type Fee, type FeePayment, type PayerRow, type Totals } from '@/entities/fee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Picker } from '@/shared/ui/Picker';
import { StatTile } from '@/shared/ui/StatTile';
import { TableTools } from '@/shared/ui/TableTools';

import { FeeCardPanel } from './FeeCardPanel';
import { FeeTermsDialog } from './FeeTermsDialog';
import { PersonName } from '@/shared/ui/PersonName';

const ALL = 'Все';

const sorted = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));

function StatusChip({ payment, free }: { payment: FeePayment | null; free: boolean }) {
  const s = statusOf(payment, free);
  return (
    <Chip size="sm" variant="soft" color={STATUS_TONE[s]} data-testid="fee-row-status">
      {STATUS_LABEL[s]}
    </Chip>
  );
}

/** Плитка «Взнос <год>»: сумма или «Не задан»; щелчок — окно суммы и основания. */
function FeeTile({ fee, onPress }: { fee: Fee; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border border-solid border-neutral-200 bg-shell-page px-4 py-3 text-left hover:border-brand-300"
      data-testid="fee-terms-open"
      data-set={fee.configured ? 'yes' : 'no'}
    >
      <span className="flex items-center justify-between gap-2 text-[12px] text-neutral-500">
        Взнос {fee.year}
        <Pencil size={14} />
      </span>
      <span className={'text-[28px] leading-none font-semibold tabular-nums ' + (fee.configured ? 'text-neutral-900' : 'text-neutral-400')} data-testid="fee-terms-amount">
        {fee.configured ? tenge(fee.amount) : 'Не задан'}
      </span>
    </button>
  );
}

function TotalsStrip({ totals, fee, onFee }: { totals: Totals; fee: Fee; onFee: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 border-b border-neutral-200 p-4 lg:grid-cols-4" data-testid="fee-totals">
      <FeeTile fee={fee} onPress={onFee} />
      <StatTile label="Оплачен" value={totals.paid} testId="fee-total-paid" />
      <StatTile label="Квитанция на проверке" value={totals.review} testId="fee-total-review" />
      <StatTile label="Не оплачен" value={totals.unpaid} testId="fee-total-unpaid" />
    </div>
  );
}

/** «Спортсмены»: все спортсмены и годовой взнос года. */
export function AthleteFeesBoard({ year, years, onYear }: { year: number; years: number[]; onYear: (y: number) => void }) {
  const narrow = useNarrow();
  const fees = useAthleteFees(year);
  const [club, setClub] = useState(ALL);
  const [region, setRegion] = useState(ALL);
  const [open, setOpen] = useState<string | null>(null);
  const [terms, setTerms] = useState(false);
  const data = fees.data;
  const clubs = useMemo(() => sorted((data?.rows ?? []).map((r) => r.club)), [data]);
  const regions = useMemo(() => sorted((data?.rows ?? []).map((r) => r.region)), [data]);
  const rows = (data?.rows ?? []).filter((r) => (club === ALL || r.club === club) && (region === ALL || r.region === region));
  // Взнос года не задан — не долг: без платежа «Сумма не задана»; отмеченное вручную видно как есть.
  const shown = (r: PayerRow) => !!data?.fee.configured || !!r.payment || r.free;

  const columns: DataColumn<PayerRow>[] = [
    {
      id: 'name',
      label: 'Спортсмен',
      rowHeader: true,
      sortValue: (r) => r.name,
      render: (r) => <PersonName name={r.name} src={r.avatar} id={r.payer} sex={r.sex} sub={narrow ? [r.club, r.region].filter(Boolean).join(' · ') : undefined} />,
    },
    ...(narrow
      ? []
      : ([
          { id: 'club', label: 'Клуб', sortValue: (r: PayerRow) => r.club, render: (r: PayerRow) => r.club || '—' },
          { id: 'region', label: 'Регион', sortValue: (r: PayerRow) => r.region, render: (r: PayerRow) => r.region || '—' },
          { id: 'paidOn', label: 'Дата', sortValue: (r: PayerRow) => r.payment?.paidOn ?? null, render: (r: PayerRow) => dmy(r.payment?.paidOn ?? null) || '—' },
          { id: 'by', label: 'Кто отметил', render: (r: PayerRow) => (r.payment?.status === 'paid' && r.payment.decidedBy) || '—' },
        ] as DataColumn<PayerRow>[])),
    {
      id: 'status',
      label: 'Состояние',
      sortValue: (r) => statusOf(r.payment, r.free),
      render: (r) =>
        shown(r) ? (
          <StatusChip payment={r.payment} free={r.free} />
        ) : (
          <span className="text-[13px] text-neutral-400" data-testid="fee-row-status">
            Сумма не задана
          </span>
        ),
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {data && <TotalsStrip totals={data.totals} fee={data.fee} onFee={() => setTerms(true)} />}
      <div className="min-h-0 flex-1">
        <DataTable
          ariaLabel="Взносы спортсменов"
          testId="fees"
          rows={rows}
          columns={columns}
          fixed={narrow}
          getId={(r) => r.payer}
          loading={!data && !fees.error}
          error={fees.error ? 'Список не загрузился: ' + fees.error : null}
          empty="Никого не нашлось"
          search={{ placeholder: 'ФИО или клуб', text: (r) => `${r.name} ${r.club}`, testId: 'fees-search' }}
          filters={
            <span className="inline-flex flex-wrap items-center gap-2">
              <Picker label="Год" value={String(year)} options={years.map((y) => ({ id: String(y), label: String(y) }))} onChange={(v) => onYear(Number(v))} className="w-24" testId="fees-year" />
              <TableTools
                place="filters"
                groups={[
                  { label: 'Клуб', items: [ALL, ...clubs], active: club, onPick: setClub },
                  { label: 'Регион', items: [ALL, ...regions], active: region, onPick: setRegion },
                ]}
              />
            </span>
          }
          onRowAction={(r) => setOpen(r.payer)}
          rowProps={(r) => ({ 'data-testid': 'fee-row', 'data-payer': r.name, 'data-club': r.club, 'data-status': shown(r) ? statusOf(r.payment, r.free) : 'none' })}
        />
      </div>
      {data && <FeeCardPanel fee={data.fee.id} payer={open} onClose={() => setOpen(null)} onChanged={fees.reload} />}
      {data && terms && (
        <FeeTermsDialog
          fee={data.fee}
          onClose={() => setTerms(false)}
          onSaved={() => {
            setTerms(false);
            fees.reload();
          }}
        />
      )}
    </div>
  );
}
