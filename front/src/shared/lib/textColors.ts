/* Цвета текста новости ✳ (12.12.2026, просьба владельца продукта; SITE.md «Новости»): небольшой набор из брендбука. В HTML
   лежит имя (`<span data-color="coral">`), а не цвет: сервер пропускает только эти имена (`server/site/html.ts`), и
   смена палитры перекрасит старые новости сама. Нового цвета — строка здесь и класс ниже. */

export const TEXT_COLORS = [
  { id: 'coral', label: 'Коралловый', swatch: 'bg-qtt-coral' },
  { id: 'blue', label: 'Синий', swatch: 'bg-qtt-blue' },
  { id: 'teal', label: 'Бирюзовый', swatch: 'bg-qtt-teal' },
  { id: 'violet', label: 'Фиолетовый', swatch: 'bg-qtt-violet' },
  { id: 'plum', label: 'Сливовый', swatch: 'bg-qtt-plum' },
  { id: 'gray', label: 'Серый', swatch: 'bg-neutral-500' },
] as const;

export type TextColor = (typeof TEXT_COLORS)[number]['id'];
export const isTextColor = (v: unknown): v is TextColor => TEXT_COLORS.some((c) => c.id === v);

/** Классы обёртки текста — у редактора и у страницы новости одни. */
export const TEXT_COLOR_CLASSES =
  '[&_[data-color=coral]]:text-qtt-coral [&_[data-color=blue]]:text-qtt-blue [&_[data-color=teal]]:text-qtt-teal [&_[data-color=violet]]:text-qtt-violet [&_[data-color=plum]]:text-qtt-plum [&_[data-color=gray]]:text-neutral-500';
