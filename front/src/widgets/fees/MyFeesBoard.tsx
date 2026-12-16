'use client';

/* Свои взносы спортсмена ✳ (08.12.2026; flows/14 Э14.7, решение совещания 04.11.2026): годовые взносы года —
   сумма, основание (видно плательщику), состояние; «Приложить квитанцию» — взнос уходит на проверку экономисту.
   Оплаты по ссылке Halyk Bank нет: банк не подключён (FEES.md «Чего нет»). */

import { Button, Chip } from '@heroui/react';
import { FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { STATUS_LABEL, STATUS_TONE, statusOf, tenge, uploadMyReceipt, useMyFees, type MyFee } from '@/entities/fee';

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

/** Взносы списком карточек ✳ 16.12.2026 (просьба владельца продукта: «списком, а не таблицей»): у каждого взноса своя
 *  карточка-контейнер — название и основание, сумма крупно золотом, состояние плашкой, «Приложить квитанцию». */
const CARD = 'flex flex-wrap items-center gap-x-8 gap-y-3 rounded-3xl glass p-5 md:p-6';
const POSTER = 'font-[family-name:var(--font-poster)] font-bold uppercase';

export function MyFeesBoard({ year }: { year: number }) {
  const fees = useMyFees(year);
  const rows = fees.data ?? [];
  return (
    <div className="flex flex-col gap-3 p-3" data-testid="my-fees">
      {fees.error && (
        <p className="m-0 px-2 text-[13px] text-red-400" data-testid="table-error">
          {fees.error}
        </p>
      )}
      {fees.data && !rows.length && (
        <p className="m-0 py-10 text-center text-[13px] text-neutral-500" data-testid="table-empty">
          Взносов на этот год нет
        </p>
      )}
      {rows.map((f) => {
        const s = statusOf(f.payment);
        const basis = [f.fee.basisTitle, f.fee.basisNumber && '№ ' + f.fee.basisNumber].filter(Boolean).join(' ');
        return (
          <article key={f.fee.id} className={CARD} data-testid="my-fee-row" data-kind={f.fee.title}>
            <span className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
              <span className={`${POSTER} text-[22px] leading-tight`}>
                {f.fee.title} · {f.fee.year}
              </span>
              {f.fee.basisFile ? (
                <a href={f.fee.basisFile} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-[13px] text-brand-700 hover:underline" data-testid="my-fee-basis">
                  <FileText size={13} /> {basis}
                </a>
              ) : (
                <span className="text-[13px] text-neutral-500" data-testid="my-fee-basis">
                  {basis}
                </span>
              )}
            </span>
            <span className={`${POSTER} text-[34px] leading-none text-yellow-400 tabular-nums`}>{tenge(f.fee.amount)}</span>
            <span className="flex flex-col">
              <Chip size="sm" variant="soft" color={STATUS_TONE[s]} data-testid="my-fee-status" data-status={s}>
                {STATUS_LABEL[s]}
              </Chip>
              {s === 'unpaid' && f.payment?.reason && (
                <span className="mt-1 text-[12px] text-red-400" data-testid="my-fee-reason">
                  {f.payment.reason}
                </span>
              )}
            </span>
            <span className="ml-auto">
              <ReceiptButton fee={f} onDone={fees.reload} />
            </span>
          </article>
        );
      })}
    </div>
  );
}
