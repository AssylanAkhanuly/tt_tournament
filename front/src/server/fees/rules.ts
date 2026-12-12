/* Правила взноса ✳ (08.12.2026; карта ролей `diagrams/flow-roles.d2`, роль 2; FEES.md) — чистые, без базы, по TDD.

   Состояние платежа плательщика по виду: нет строки — «не оплачен»; `review` — квитанция плательщика на проверке;
   `paid` — оплачен (`bank` — по ссылке банка, подтверждается сама; `receipt` — экономист подтвердил квитанцию;
   `manual` — экономист подтвердил без квитанции); `unpaid` — отказ (причина хранится у платежа и в журнале).

   Три действия карты — «Подтвердить», «Подтвердить с пометкой», «Отказать с причиной» — экономист жмёт и сам, без
   квитанции ✳ (09.12.2026, просьба владельца продукта: «чтобы можно было вручную»):
   - квитанция плательщика: «не оплачен» → «на проверке» (оплаченный — нельзя);
   - «Подтвердить» / «с пометкой» (пометка обязательна): «на проверке» → «оплачен» по квитанции; «не оплачен» →
     «оплачен» вручную; уже оплаченный — нельзя;
   - «Отказать с причиной» (причина обязательна): «на проверке» или оплаченный экономистом → «не оплачен»; у «не
     оплачен» отказывать не в чем, подтверждённый банком — не трогается. */

export type Status = 'unpaid' | 'review' | 'paid';
export type Method = '' | 'bank' | 'receipt' | 'manual';
export type State = { status: Status; method: Method } | null;

export type Action = { do: 'receipt' } | { do: 'confirm' } | { do: 'confirm_note'; note: string } | { do: 'reject'; reason: string };

export class FeeError extends Error {}

const need = (v: string, text: string) => {
  if (!v.trim()) throw new FeeError(text);
};

export const isPaid = (s: State) => s?.status === 'paid';

export function next(s: State, a: Action): { status: Status; method: Method } {
  const status = s?.status ?? 'unpaid';
  if (a.do === 'receipt') {
    if (status === 'paid') throw new FeeError('Взнос уже оплачен.');
    return { status: 'review', method: 'receipt' };
  }
  if (a.do === 'reject') {
    if (status === 'unpaid') throw new FeeError('Отказывать не в чем.');
    if (s?.method === 'bank') throw new FeeError('Платёж подтверждён банком.');
    need(a.reason, 'Укажите причину отказа.');
    return { status: 'unpaid', method: '' };
  }
  if (status === 'paid') throw new FeeError('Взнос уже оплачен.');
  if (a.do === 'confirm_note') need(a.note, 'Напишите пометку.');
  return { status: 'paid', method: status === 'review' ? 'receipt' : 'manual' };
}
