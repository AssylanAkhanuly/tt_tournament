/* Подписи полей и значений в «Изменениях» публикации ✳ (30.11.2026). Сервер отдаёт изменения именами полей
   ответа турнира (`publication.ts`) и значениями как есть; здесь — как их прочесть человеку. */

import { FORMAT_LABEL, LEVEL_LABEL, SEX_LABEL, type TournamentFormat, type TournamentLevel, type TournamentSex } from '@/entities/tournament';

export const FIELD_LABEL: Record<string, string> = {
  name: 'Название',
  description: 'Описание',
  starts_at: 'Начало',
  ends_at: 'Окончание',
  region: 'Регион',
  city: 'Город',
  venue: 'Адрес, зал',
  format: 'Система',
  group_size: 'Игроков в группе',
  games_to_win: 'Матч до побед',
  level: 'Уровень',
  is_rating: 'Рейтинговый',
  template: 'Вид соревнования',
  sex: 'Пол',
  age_min: 'Возраст от',
  age_max: 'Возраст до',
  rating_min: 'Рейтинг от',
  rating_max: 'Рейтинг до',
  applicant_kinds: 'Кто подаёт заявку',
  participant_limit: 'Предел участников',
  region_quota: 'Квота региона',
};

/** `category` следует за видом соревнования и отдельной строкой не показывается. */
export const shown = (field: string) => field in FIELD_LABEL;

const APPLICANT: Record<string, string> = { self: 'Спортсмен сам', regional_head_coach: 'Старший тренер региона' };
const day = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

export function valueText(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return field === 'sex' ? SEX_LABEL[''] : '—';
  switch (field) {
    case 'starts_at':
      return new Date(String(v)).toLocaleDateString('ru-RU');
    case 'ends_at':
      return day(String(v));
    case 'format':
      return FORMAT_LABEL[v as TournamentFormat] ?? String(v);
    case 'level':
      return LEVEL_LABEL[v as TournamentLevel] ?? String(v);
    case 'sex':
      return SEX_LABEL[v as TournamentSex] ?? String(v);
    case 'is_rating':
      return v ? 'Да' : 'Нет';
    case 'rating_min':
    case 'rating_max':
      return Number(v).toFixed(2).replace('.', ',');
    case 'applicant_kinds':
      return (v as string[]).map((k) => APPLICANT[k] ?? k).join(', ');
    default:
      return String(v);
  }
}
