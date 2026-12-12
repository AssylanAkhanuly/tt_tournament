'use client';

/* «Спортсмены» старшего тренера региона ✳ (09.12.2026, просьба владельца продукта: «в сайдбаре — его спортсмены»):
   рейтинг-лист в оболочке кабинета, открыт на его регионе (регион — из роли), в отборе «Регион» — только его регионы.
   Правок председателя ГСК здесь нет; строка открывает карточку спортсмена. */

import { useSession, regionsFor, ROLE_REGIONAL_HEAD_COACH } from '@/entities/session';
import { RatingListView } from '@/views/rating';

import { CoachShell } from './CoachShell';

export function CoachPlayersView() {
  const { user } = useSession();
  const regions = regionsFor(user, ROLE_REGIONAL_HEAD_COACH);
  // Оболочку кладёт сам лист (`shell`): иначе он обернётся оболочкой рейтинга.
  if (!user) return <CoachShell active="Спортсмены">{null}</CoachShell>;
  return <RatingListView key={regions.join('|')} regions={regions} shell={(children) => <CoachShell active="Спортсмены" bleed>{children}</CoachShell>} />;
}
