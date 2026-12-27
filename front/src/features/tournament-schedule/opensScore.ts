/* Открывает ли матч окно счёта (`CorrectScoreDialog`) тому, кто смотрит ✳ (27.12.2026 — одно правило на «Расписание» и
   «Столы»). Права — с сервера, экран их не расширяет:
   - сыгранный (не неявка) — «Исправить счёт» тому, кто правит (`canCorrect`);
   - несыгранный с известной парой — «Внести счёт» главному судье, секретарю, тому, у кого полномочия, и
     администратору федерации (`canEnter`; с 27.12.2026 — у любого турнира, с судьями стола тоже). */

import type { Schedule, ScheduledMatch } from '@/entities/tournament';

export function opensScore(s: Schedule, m: ScheduledMatch): boolean {
  if (m.status === 'finished') return s.canCorrect && !m.isWalkover;
  return !!m.player1 && !!m.player2 && s.canEnter;
}
