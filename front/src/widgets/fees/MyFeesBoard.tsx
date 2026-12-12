'use client';

/* Свои взносы спортсмена ✳ (08.12.2026; flows/14 Э14.7, решение совещания 04.11.2026): годовые взносы года —
   сумма, основание (видно плательщику), состояние; «Приложить квитанцию» — взнос уходит на проверку экономисту.
   Оплаты по ссылке Halyk Bank нет: банк не подключён (FEES.md «Чего нет»). */

import { Button, Chip } from '@heroui/react';
import { FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { STATUS_LABEL, STATUS_TONE, statusOf, tenge, uploadMyReceipt, useMyFees, type MyFee } from '@/entities/fee';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

function ReceiptButton({ fee, onDone }: { fee: MyFee; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = statusOf(fee.payment);
  if (status === 'paid') return null;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <input
        ref={ref}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        className="hidden"
        data-testid="my-fee-receipt-input"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setError(null);
          try {
            await uploadMyReceipt(fee.fee.id, f);
            onDone();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button size="sm" variant="secondary" className="rounded-xl" isDisabled={busy} onPress={() => ref.current?.click()} data-testid="my-fee-receipt">
        <Upload size={14} /> {status === 'review' ? 'Заменить квитанцию' : 'Приложить квитанцию'}
      </Button>
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </span>
  );
}

export function MyFeesBoard({ year }: { year: number }) {
  const fees = useMyFees(year);
  const columns: DataColumn<MyFee>[] = [
    {
      id: 'title',
      label: 'Взнос',
      rowHeader: true,
      render: (f) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">
            {f.fee.title} · {f.fee.year}
          </span>
          {f.fee.basisFile ? (
            <a href={f.fee.basisFile} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-brand-700 hover:underline" data-testid="my-fee-basis">
              <FileText size={12} /> {[f.fee.basisTitle, f.fee.basisNumber && '№ ' + f.fee.basisNumber].filter(Boolean).join(' ')}
            </a>
          ) : (
            <span className="text-[12px] text-neutral-500" data-testid="my-fee-basis">
              {[f.fee.basisTitle, f.fee.basisNumber && '№ ' + f.fee.basisNumber].filter(Boolean).join(' ')}
            </span>
          )}
        </span>
      ),
    },
    { id: 'amount', label: 'Сумма', align: 'right', render: (f) => <span className="tabular-nums">{tenge(f.fee.amount)}</span> },
    {
      id: 'status',
      label: 'Состояние',
      render: (f) => {
        const s = statusOf(f.payment);
        return (
          <span className="flex flex-col">
            <Chip size="sm" variant="soft" color={STATUS_TONE[s]} data-testid="my-fee-status" data-status={s}>
              {STATUS_LABEL[s]}
            </Chip>
            {s === 'unpaid' && f.payment?.reason && (
              <span className="mt-1 text-[12px] text-red-600" data-testid="my-fee-reason">
                {f.payment.reason}
              </span>
            )}
          </span>
        );
      },
    },
    { id: 'actions', label: '', align: 'right', render: (f) => <ReceiptButton fee={f} onDone={fees.reload} /> },
  ];
  return (
    <DataTable
      ariaLabel="Взносы"
      testId="my-fees"
      rows={fees.data ?? []}
      columns={columns}
      getId={(f) => f.fee.id}
      loading={!fees.data && !fees.error}
      error={fees.error}
      empty="Взносов на этот год нет"
      rowProps={(f) => ({ 'data-testid': 'my-fee-row', 'data-kind': f.fee.title })}
    />
  );
}
