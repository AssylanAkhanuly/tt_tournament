import { useSyncExternalStore } from 'react';

/* Отдельным модулем ✳ 27.12.2026: сайту нужен только он, а не весь набор кабинетов (`shared/kit/app`). */

/** Узкий экран — телефон ✳ (11.09.2026): по нему приложение берёт телефонную
    оболочку вместо десктопной. На сервере экран считается широким; после
    гидратации значение уточняется. */
const NARROW = '(max-width: 767px)';
const subscribeNarrow = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
}
