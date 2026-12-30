/* MVP для показа на stage ✳ (21.12.2026, решение владельца продукта: «скрыть часть функций; у ГСК — календарь и турниры,
   и только; судья, спортсмен, технический специалист, старший тренер региона; остальное — невидимо»). Одно место на
   всё приложение: выключить — `MVP = false`, и всё скрытое вернётся. Скрыто из меню и из «Работать как»; страницы и ручки
   не удалены — по адресу открываются. Список — ACCESS.md «MVP». */

export const MVP = true;

/** Кабинеты, что видны в MVP. Администратор федерации — целиком (учётки, роли, сайт); должности турнира (главный судья,
 *  секретарь, заместитель) — внутри кабинета судьи. */
export const MVP_CABINETS = new Set([
  'federation_admin',
  'gsk_chairman',
  'technician',
  'technical_admin',
  'referee',
  'chief_referee',
  'chief_secretary',
  'deputy_chief_referee',
  'regional_head_coach',
  // ✳ 30.12.2026: тренер, который едет с командой региона, — тот же кабинет.
  'region_representative',
  'player',
  // ✳ 29.12.2026 (замечание федерации «роль экономист/бухгалтер не заведена»): вместе со «Взносами» спортсмена.
  'economist',
  // ✳ 29.12.2026: Евразийская лига — Оргкомитет, представитель и тренер команды.
  'league_admin',
  'league_division_admin',
  'league_applications',
  'league_registry',
  'league_finance',
  'league_tours',
  'league_judge',
  'league_support',
  'league_observer',
  'team_owner',
  'team_coach',
]);

/** Виден ли кабинет роли. */
export const cabinetShown = (kind: string) => !MVP || MVP_CABINETS.has(kind);

/** Отбор пунктов меню: в MVP — только перечисленные. */
export const mvpOnly = <T,>(items: T[], keep: (item: T) => boolean) => (MVP ? items.filter(keep) : items);
