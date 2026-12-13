'use client';

/* Включает выбранный язык после загрузки ✳ (14.12.2026): сервер рисует по-русски (`shared/i18n/config.ts`). */

import { useEffect } from 'react';

import { setLang, storedLang } from '@/shared/i18n/config';

export function I18nRoot() {
  useEffect(() => {
    const lang = storedLang();
    if (lang !== 'ru') setLang(lang);
  }, []);
  return null;
}
