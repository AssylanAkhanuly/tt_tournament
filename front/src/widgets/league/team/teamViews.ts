/* Части заявки команды ✳ (29.12.2026) — одни на страницу команды (колонка значков) и на окно Лиги (вкладки). */

import { ClipboardList, IdCard, ReceiptText, Users } from 'lucide-react';

export type TeamAppView = 'info' | 'players' | 'officials' | 'payment';

export const TEAM_VIEWS: { id: TeamAppView; label: string; icon: typeof Users }[] = [
  { id: 'info', label: 'Данные', icon: ClipboardList },
  { id: 'players', label: 'Игроки', icon: Users },
  { id: 'officials', label: 'Официальные', icon: IdCard },
  { id: 'payment', label: 'Взнос', icon: ReceiptText },
];
