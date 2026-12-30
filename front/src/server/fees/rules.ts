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

/** До скольких лет взнос не платят ✳ (31.12.2026, просьба федерации в переписке, со слов владельца продукта). */
export const FREE_UNDER = 18;

/** Освобождён ли от взноса по возрасту на день `on` («ГГГГ-ММ-ДД»): по дате рождения — полных лет меньше 18; известен только год — считаем
    год минус год рождения (наше допущение, QUESTIONS 6.5). Ни даты, ни года — платит. */
export function freeByAge(p: { birthDate: string | null; birthYear: number | null } | undefined, on: string): boolean {
  if (!p) return false;
  const year = Number(on.slice(0, 4));
  if (p.birthDate) {
    const born = p.birthDate.slice(0, 10);
    return year - Number(born.slice(0, 4)) - (on.slice(5, 10) < born.slice(5) ? 1 : 0) < FREE_UNDER;
  }
  return p.birthYear !== null && year - p.birthYear < FREE_UNDER;
}

/** День, на который смотрят возраст в списке взносов года: сегодня, у другого года — его ближайший край. */
export const dayOfYear = (year: number, today: string) => {
  const now = Number(today.slice(0, 4));
  return year === now ? today : year > now ? `${year}-01-01` : `${year}-12-31`;
};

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
