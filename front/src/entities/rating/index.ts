/* Рейтинг: одна точка входа для экранов.

   Расчёта на фронте больше нет ✳ (10.09.2026, решение владельца продукта):
   боевая реализация одна и живёт на бэкенде (`back/rating/engine.py`), фронт
   только показывает и зовёт ручку предпросчёта для калибровки. Прежняя
   TypeScript-копия движка удалена — две реализации одной методики неизбежно
   разъезжаются. Устройство целиком — RATING.md в корне. */

export * from './api/types';
export * from './api/client';
export * from './api/journal';
export * from './api/calibration';
export * from './api/hooks';
export * from './api/analytics';
export * from './lib/format';
