'use client';

/* Язык интерфейса ✳ (14.12.2026, решение владельца продукта: «настоящий переключатель языка»). i18next + react-i18next,
   ресурсы — `locales/{ru,kk,en}/<namespace>.json` (README рядом). Пока переведён кабинет спортсмена (namespace
   `player`); переводы на казахский и английский — наши, подлежат проверке федерацией.

   Сервер рисует по-русски, выбранный язык включается после загрузки (`I18nRoot`): иначе разметка сервера и браузера
   разошлась бы при гидратации. Выбор — на устройстве (`localStorage`). */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from './locales/en/common.json';
import enPlayer from './locales/en/player.json';
import kkCommon from './locales/kk/common.json';
import kkPlayer from './locales/kk/player.json';
import ruCommon from './locales/ru/common.json';
import ruPlayer from './locales/ru/player.json';

export type Lang = 'ru' | 'kk' | 'en';
export const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: 'ru', short: 'Рус', name: 'Русский' },
  { id: 'kk', short: 'Қаз', name: 'Қазақша' },
  { id: 'en', short: 'Eng', name: 'English' },
];
const KEY = 'fnt-lang';

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      ru: { common: ruCommon, player: ruPlayer },
      kk: { common: kkCommon, player: kkPlayer },
      en: { common: enCommon, player: enPlayer },
    },
    lng: 'ru',
    fallbackLng: 'ru',
    defaultNS: 'player',
    interpolation: { escapeValue: false },
  });
}

export function storedLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'kk' || v === 'en' ? v : 'ru';
  } catch {
    return 'ru';
  }
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Хранилище закрыто — язык до перезагрузки.
  }
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
}

export { i18n };
