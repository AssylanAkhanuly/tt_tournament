import type { TeamAthlete, TeamCoach } from '@/server/site/teams';

/* Человек на «сцене» сборной (`TeamStage`). Отдельно от неё: собирает список сервер, а функции из клиентского модуля он
   вызвать не может. */

export type Person = {
  id: string;
  name: string;
  sex: string;
  photo: string | null;
  figure: string | null;
  /** Место в рейтинге — за спиной. */
  place: number | null;
  /** Надпись сбоку от щита. */
  side: string | null;
  /** Должность тренера. */
  role: string | null;
  href: string | null;
  achievements: TeamAthlete['achievements'];
};

export const ofAthlete = (a: TeamAthlete): Person => ({
  id: a.id, name: a.name, sex: a.sex, photo: a.photo, figure: a.figure, place: a.listPlace, side: a.squad === 'extended' ? 'Расширенный состав' : 'Основной состав',
  role: null, href: `/rating/${a.id}`, achievements: a.achievements,
});

export const ofCoach = (c: TeamCoach): Person => ({
  id: c.id, name: c.name, sex: '', photo: c.photo, figure: c.figure, place: null, side: null, role: c.role, href: null, achievements: [],
});
