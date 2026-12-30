import 'server-only';

import type { Exec } from '../db/client';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import type { Tournament } from './admission';

/* Турнир в журнале действий ✳ (30.11.2026, flows/01 Э1.7; ACCESS.md «Журнал»): заведён, изменены
   сведения (что было и что стало по каждому полю), опубликован (номер версии), удалён. Роль автора — та, что дала право: турниры
   заводят и правят администратор федерации, председатель ГСК, администратор клуба, главный судья. */

const ROLES = ['federation_admin', 'gsk_chairman', 'club_admin', 'chief_referee'];

/** Поля «Сведений» и их подписи в журнале — как на экране. */
const LABELS: Partial<Record<keyof Tournament, string>> = {
  name: 'Название',
  description: 'Описание',
  startsAt: 'Начало',
  endsAt: 'Окончание',
  region: 'Регион',
  city: 'Город',
  venue: 'Адрес, зал',
  format: 'Система',
  groupSize: 'Игроков в группе',
  poolCount: 'Подгрупп',
  drawPlaces: 'Места по жребию',
  drawPot: 'Тянут вместе',
  poolAdvance: 'Выходят из подгруппы',
  finalFormat: 'Финал',
  lowerFinal: 'Финал за места ниже',
  playPlaces: 'Розыгрыш всех мест',
  noThirdPlaceMatch: 'Два третьих места',
  scheduleTables: 'Столов',
  scheduleMatchMinutes: 'Матч, минут',
  scheduleDays: 'Игровые дни',
  noTableReferees: 'Без судей стола',
  gamesToWin: 'Матч до побед',
  level: 'Уровень',
  division: 'Команда',
  isRating: 'Рейтинговый',
  ageMin: 'Возраст от',
  ageMax: 'Возраст до',
  sex: 'Пол',
  discipline: 'Разряд',
  participantLimit: 'Предел участников',
  regionQuota: 'Квота региона',
  annualFeeRequired: 'Годовой взнос',
  documentsRequired: 'Документы к заявке',
  ratingMin: 'Рейтинг от',
  ratingMax: 'Рейтинг до',
  templateId: 'Вид соревнования',
  category: 'Категория',
};

const shown = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'boolean') return v ? 'да' : 'нет';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 120 ? s.slice(0, 119) + '…' : s;
};

/** Что поменялось между двумя состояниями турнира — только поля с подписью. */
export function tournamentChanges(before: Tournament, after: Tournament): Change[] {
  const out: Change[] = [];
  for (const [key, label] of Object.entries(LABELS) as [keyof Tournament, string][]) {
    const was = shown(before[key]);
    const now = shown(after[key]);
    if (was !== now) out.push({ label, before: was, after: now });
  }
  return out;
}

const object = (t: Tournament) => ({ type: 'tournament', id: t.id, label: t.name });

export async function auditTournament(x: Exec, user: User, action: 'tournament_created' | 'tournament_updated' | 'tournament_published' | 'tournament_deleted', t: Tournament, details: Change[] = []) {
  await audit(x, { actor: user, role: await actingRole(x, user, ROLES), action, object: object(t), details });
}
