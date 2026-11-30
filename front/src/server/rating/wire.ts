import 'server-only';

import { isoDateTime } from '../http/drf';
import { ageCategory } from './engine';
import type { ratingRatingentry, ratingRatingprofile } from '../db/schema';

/* Форма ответов рейтинга — как сериализаторы back/rating/serializers.py ✳ (29.11.2026). Числа — строками
   с точными знаками (как DecimalField DRF): два знака не теряются в плавающей точке клиента (п. 6.4). */

export type ProfileRow = typeof ratingRatingprofile.$inferSelect;
export type EntryRow = typeof ratingRatingentry.$inferSelect;

export const ORIGIN_LABELS: Record<string, string> = {
  new: 'Новый спортсмен (п. 6.1)', legacy: 'Перенос прежнего (п. 6.3)', ittf: 'Из позиции ITTF (п. 17)',
};
export const STATUS_LABELS: Record<string, string> = {
  no_matches: 'Нет матчей', active: 'Активен', inactive: 'Неактивен', void: 'Рейтинг аннулирован',
};
export const KIND_LABELS: Record<string, string> = {
  match: 'Матч',
  no_show: 'Неявка без уважительной причины (п. 15.4–15.6)',
  prize: 'Надбавка за призовое место (п. 10.6)',
  correction: 'Исправление (п. 21.5–21.6)',
  start: 'Стартовое значение (п. 6, 17)',
  void: 'Аннулирование за неактивность (п. 18.4)',
  merge: 'Объединение карточек (п. 5.3)',
  remove: 'Удалён из рейтинга',
  restore: 'Возвращён в рейтинг',
  details: 'Изменены личные данные',
};

/** `RatingProfileSerializer`: строка листа и шапка карточки. `year` — текущий год (возрастная ступень). */
export function profileWire(p: ProfileRow, name: string, year = new Date().getFullYear()) {
  return {
    user_id: p.userId,
    name,
    value: p.value,
    origin: p.origin,
    origin_label: ORIGIN_LABELS[p.origin] ?? p.origin,
    start_value: p.startValue,
    ittf_position: p.ittfPosition,
    matches_played: p.matchesPlayed,
    wins: p.wins,
    losses: p.losses,
    no_shows: p.noShows,
    last_match_at: p.lastMatchAt,
    status: p.status,
    status_label: STATUS_LABELS[p.status] ?? p.status,
    sex: p.sex,
    birth_year: p.birthYear,
    birth_date: p.birthDate,
    age_category: p.birthYear ? ageCategory(year, p.birthYear) : null,
    region: p.region,
    updated_at: isoDateTime(p.updatedAt),
    removed_at: isoDateTime(p.removedAt),
  };
}

/** `RatingEntrySerializer`: строка истории со слагаемыми (п. 4.6). */
export function entryWire(e: EntryRow, names: { tournament?: string | null; opponent?: string | null }) {
  return {
    id: e.id,
    kind: e.kind,
    kind_label: KIND_LABELS[e.kind] ?? e.kind,
    occurred_at: e.occurredAt,
    tournament: e.tournamentId,
    tournament_name: names.tournament ?? null,
    opponent: e.opponentId,
    opponent_name: names.opponent ?? null,
    score: e.score,
    won: e.won,
    before: e.before,
    delta: e.delta,
    after: e.after,
    expected: e.expected,
    d: e.d,
    k: e.k,
    c: e.c,
    p: e.p,
    capped: e.capped,
    transition: e.transition,
    reason: e.reason,
    is_reverted: e.isReverted,
    created_at: isoDateTime(e.createdAt),
  };
}
