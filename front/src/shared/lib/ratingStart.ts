/* Старт нового спортсмена ✳ (22.12.2026, решение владельца продукта): на проде — 10,00, на stage и локально — 1,00
   Положения (п. 6.1). Значение задаёт переменная окружения NEXT_PUBLIC_RATING_NEW_PLAYER_START (Vercel → только
   Production). Публичная, потому что одно число нужно и серверу (строка `start` новой карточки), и подписи «Старт» в
   окне «Добавить спортсмена»; Next подставляет её при сборке. Нет переменной или не число больше нуля — 1,00.
   Уже заведённые карточки не меняются: их старт лежит строкой журнала. RATING.md, раздел 3.6. */

export function newPlayerStart(): number {
  const value = Number(String(process.env.NEXT_PUBLIC_RATING_NEW_PLAYER_START ?? '').trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 1.0;
}
