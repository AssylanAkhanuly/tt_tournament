/* Состояние заявки команды ✳ (29.12.2026; Положение ЕЛНТ п. 3.3, документ ролей, правило 6; LEAGUE.md «Заявка команды»).
   Чистые правила, без базы: черновик → на проверке → принята; возвращённая — «отклонена» с причиной, исправляют и подают
   снова. Проверок две — взнос и состав; «Принята» наступает сама, когда есть обе. */

export type Status = 'draft' | 'submitted' | 'accepted' | 'rejected';
export type Payment = 'none' | 'review' | 'confirmed' | 'returned';

export interface State { status: Status; payment: Payment; squadOk: boolean }

/** Нужен ли взнос: 0 — лига без взноса; сумма не задана — чек всё равно нужен. */
export const feeRequired = (fee: string | number | null) => fee === null || Number(fee) > 0;

/** Обе проверки пройдены? */
export const settled = (s: State, needsFee: boolean): Status => (s.status === 'submitted' && s.squadOk && (!needsFee || s.payment === 'confirmed') ? 'accepted' : s.status);

export interface Limits { squadMin: number; squadMax: number; officialsMax: number }
export interface Contents { players: number; officials: number; rejectedPlayers: string[]; receipt: boolean; payment: Payment }

/** Чего не хватает, чтобы подать заявку. */
export function missing(c: Contents, l: Limits, needsFee: boolean): string[] {
  const out: string[] = [];
  if (c.players < l.squadMin) out.push(`Игроков — не меньше ${l.squadMin}`);
  if (c.players > l.squadMax) out.push(`Игроков — не больше ${l.squadMax}`);
  if (c.officials > l.officialsMax) out.push(`Официальных лиц — не больше ${l.officialsMax}`);
  for (const name of c.rejectedPlayers) out.push(`Игрок отклонён: ${name}`);
  if (needsFee && (!c.receipt || c.payment === 'returned')) out.push(c.payment === 'returned' ? 'Приложите новый чек' : 'Приложите чек об оплате взноса');
  return out;
}

/** Страны команд ✳ (29.12.2026) — список действующей системы (usteltennis.kz), домашняя первой. */
export const HOME_COUNTRY = 'Казахстан';
export const TEAM_COUNTRIES = [HOME_COUNTRY, 'Азербайджан', 'Кыргызстан', 'Монголия', 'ОАЭ', 'Россия', 'Таджикистан', 'Туркменистан', 'Узбекистан'];

export const POSITIONS: Record<string, string> = {
  club_head: 'Руководитель клуба', head_coach: 'Главный тренер', coach: 'Тренер', coach_rep: 'Тренер–представитель', doctor: 'Врач', masseur: 'Массажист',
};
