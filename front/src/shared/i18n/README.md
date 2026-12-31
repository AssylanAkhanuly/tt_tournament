# i18n (мультиязычность)

Движок — **i18next + react-i18next** (RU/KK/EN), общий с приложением (Expo).
Ресурсы — JSON по локалям: `locales/{ru,kk,en}/<namespace>.json`.

Сайт федерации ✳ (31.12.2026) — `Site.tsx` (`<T>`, `useSiteText`) и `siteText.ts`; словари `locales/{kk,en}/site.json`, ключ — русская
строка. Устройство — SITE.md «Языки».

Проводка ✳ (14.12.2026 — сделана: `config.ts` без детектора, язык — `localStorage`, включает `shared/ui/I18nRoot`
после загрузки; namespace `player` — кабинет спортсмена; переводы kk/en — наши, на проверку федерации). Исходный план:
1. `config.ts` — инициализация i18next + `LanguageDetector` (`localStorage`/`navigator`).
2. Клиентский `Provider` (`I18nextProvider` или `initReactI18next`) в `app`-обёртке.
3. В компонентах: `const { t } = useTranslation(); t("app_title")`.

Ключи типобезопасны через TS-augmentation (`i18next.d.ts`, `resources`).
Контент CMS переводится отдельно (`wagtail-localize`), данные хранятся как введены
(см. ARCHITECTURE.md → «Мультиязычность», QUESTIONS 14.1).
