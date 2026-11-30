/* Правки рейтинга председателем ГСК: исправление значения («Редактировать»,
   ✳ 03.11.2026; неявки и объединения с карточки нет) — диалогом по образцу макетов председателя (Э5.4, Э5.9). Заведение
   спортсмена ✳ (11.09.2026). Диалоги турнира протоколом вручную (турнир,
   участник, матч) удалены вместе с разделом «Турниры» ✳ (28.10.2026, решение
   владельца продукта). ✳ (30.11.2026) Личные данные спортсмена, загрузка
   рейтинг-листа из Excel и возрастные категории турнира после заведения. */

export { CorrectionDialog } from './CorrectionDialog';
export { RemoveDialog, RestoreButton } from './RemoveDialog';
export { AthleteDialog, AthleteForm } from './AthleteDialog';
export { AthleteEditDialog } from './AthleteEditDialog';
export { ImportListDialog } from './ImportListDialog';
export { ImportListForm } from './ImportListForm';
export { AgeCategoriesDialog } from './AgeCategoriesDialog';
export { useRatingActions } from './useRatingActions';
