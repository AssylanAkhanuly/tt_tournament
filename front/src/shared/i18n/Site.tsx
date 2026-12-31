'use client';

/* Перевод в разметке сайта ✳ (31.12.2026): `<T>Новости</T>` — и в серверных страницах, и в клиентских; `useSiteText()` — для подсказок
   полей и `aria-label`. Правила перевода — `siteText.ts`. */

import { Children, useSyncExternalStore, type ReactNode } from 'react';

import { i18n, type Lang } from './config';
import { siteText } from './siteText';

const subscribe = (on: () => void) => {
  i18n.on('languageChanged', on);
  return () => i18n.off('languageChanged', on);
};
const current = (): Lang => (i18n.language === 'kk' || i18n.language === 'en' ? i18n.language : 'ru');

/** Пока часть страницы оживает, язык — русский, как у разметки сервера: браузер оживляет её кусками, и язык мог смениться раньше. */
export const useSiteLang = (): Lang => useSyncExternalStore(subscribe, current, () => 'ru');

export function useSiteText(): (s: string, sense?: string) => string {
  const lang = useSiteLang();
  return (s, sense) => siteText(s, lang, sense);
}

/** Переводит текст; разметку внутри не трогает. `sense` — значение слова (`siteText`). */
export function T({ children, sense }: { children: ReactNode; sense?: string }) {
  const t = useSiteText();
  const parts = Children.toArray(children);
  return parts.every((p) => typeof p === 'string' || typeof p === 'number') ? <>{t(parts.join(''), sense)}</> : <>{children}</>;
}
