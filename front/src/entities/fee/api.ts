/* Годовой взнос спортсмена — транспорт и модель ✳ (08.12.2026; роль 2 по карте ролей, FEES.md). Единственное место, где
   фронт ходит в `/api/fees/`. Платёж один — годовой взнос спортсмена; состояния и переходы считает сервер
   (`server/fees/rules.ts`), экран только показывает и отправляет. */

import { request, send } from '@/shared/lib/http';
import { useLoad } from '@/shared/lib/useLoad';

/** `free` — по возрасту взнос не платят (до 18 лет) ✳ 31.12.2026. */
export type FeeStatus = 'unpaid' | 'review' | 'paid' | 'free';
export type FeeMethod = '' | 'bank' | 'receipt' | 'manual';

/** Взнос года: сумма вместе с основанием; `configured` — сумма и основание заданы. */
export type Fee = {
  id: string;
  year: number;
  title: string;
  amount: string;
  configured: boolean;
  basisTitle: string;
  basisNumber: string;
  basisFile: string | null;
  validFrom: string | null;
};

export type FeePayment = {
  id: string;
  status: FeeStatus;
  statusLabel: string;
  method: FeeMethod;
  methodLabel: string;
  amount: string;
  paidOn: string | null;
  hasReceipt: boolean;
  receiptUploadedAt: string | null;
  note: string;
  reason: string;
  decidedBy: string;
  decidedAt: string | null;
};

export type Totals = { paid: number; review: number; unpaid: number };
export type PayerRow = { payer: string; name: string; avatar?: string | null; sex?: string; club: string; region: string; birthYear: number | null; free: boolean; payment: FeePayment | null };
export type Athletes = { fee: Fee; rows: PayerRow[]; totals: Totals };
export type FeeCard = {
  fee: Fee;
  payer: { id: string; name: string; region: string; club: string };
  free: boolean;
  payment: FeePayment | null;
  history: { at: string | null; who: string; action: string; details: { label: string; before: string | null; after: string | null }[] }[];
};
export type MyFee = { fee: Fee; free: boolean; payment: FeePayment | null };

/** Что правит экономист: сумма — вместе с основанием. */
export type FeeTerms = { amount: string; basisTitle: string; basisNumber: string; validFrom: string | null };
/** Три действия карты ролей: подтвердить, подтвердить с пометкой, отказать с причиной. */
export type FeeAction = { do: 'confirm'; amount: string } | { do: 'confirm_note'; note: string; amount: string } | { do: 'reject'; reason: string };
export type JournalRow = { id: string; at: string | null; who: string; action: string; actionLabel: string; object: string; details: { label: string; before: string | null; after: string | null }[] };

export const STATUS_TONE: Record<FeeStatus, 'success' | 'warning' | 'default'> = { paid: 'success', review: 'warning', unpaid: 'default', free: 'default' };
export const STATUS_LABEL: Record<FeeStatus, string> = { unpaid: 'Не оплачен', review: 'Квитанция на проверке', paid: 'Оплачен', free: 'До 18 лет — не платит' };
export const statusOf = (p: FeePayment | null, free = false): FeeStatus => (free && (p?.status ?? 'unpaid') === 'unpaid' ? 'free' : (p?.status ?? 'unpaid'));

/** «12500.00» → «12 500 ₸». */
export const tenge = (v: string | number) => Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₸';
export const dmy = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('ru-RU') : '');

const F = '/api/fees/';

async function upload<T>(url: string, form: FormData): Promise<T> {
  const res = await fetch(url, { method: 'POST', credentials: 'include', body: form });
  const body = (await res.json().catch(() => ({}))) as { detail?: string };
  if (!res.ok) throw new Error(body.detail ?? `Ошибка (${res.status})`);
  return body as T;
}

export const fetchFee = (year: number) => request<Fee>(`${F}year/?year=${year}`);
export const updateFeeTerms = (id: string, d: FeeTerms) => send<Fee>(`${F}year/${id}/`, 'PATCH', d);
export function uploadFeeBasis(id: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return upload<Fee>(`${F}year/${id}/basis/`, form);
}
export const fetchAthleteFees = (year: number) => request<Athletes>(`${F}athletes/?year=${year}`);
export const fetchFeeCard = (fee: string, payer: string) => request<FeeCard>(`${F}card/?kind=${fee}&payer=${payer}`);
export const actOnFee = (fee: string, payer: string, a: FeeAction) => send<FeeCard>(F + 'act/', 'POST', { kind: fee, payer, ...a });
export const receiptUrl = (paymentId: string) => `${F}receipt/${paymentId}/`;
export const fetchFeeJournal = () => request<JournalRow[]>(F + 'journal/');

export const fetchMyFees = (year: number) => request<MyFee[]>(`${F}me/?year=${year}`);
export function uploadMyReceipt(fee: string, file: File) {
  const form = new FormData();
  form.append('kind', fee);
  form.append('file', file);
  return upload<MyFee[]>(F + 'me/receipt/', form);
}

export const useAthleteFees = (year: number) => useLoad(() => fetchAthleteFees(year), 'fee-athletes-' + year);
export const useMyFees = (year: number) => useLoad(() => fetchMyFees(year), 'my-fees-' + year);
export const useFeeJournal = () => useLoad(fetchFeeJournal, 'fee-journal');
