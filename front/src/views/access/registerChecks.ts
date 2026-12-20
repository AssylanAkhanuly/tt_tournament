/* Шаги: 0 — ФИО, 1 — данные, 2 — документ, 3 — вход, 4 — согласие ✳ 21.12.2026 («разбить на шаги, а не одной длинной»).
   Проверка шага регистрации на месте ✳ (21.12.2026, просьба владельца продукта: «проверять на этом шаге, а не после
   отправки»). Те же правила и тексты, что у сервера (`server/registration/rules.ts`, `server/users/accounts.ts`); сервер
   проверяет ещё раз — занятую почту и телефон знает только он. Ключи ошибок — как у сервера. */

import type { NewAccount, PersonalData } from '@/entities/access';

export type StepData = { personal: PersonalData; identity: File | null; account: NewAccount; consent: boolean; truthful: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FILE_MAX = 4 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export function checkStep(step: number, d: StepData, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  const p = d.personal;
  if (step === 0) {
    if (!p.lastName.trim()) e.name = 'Укажите фамилию.';
    else if ([p.lastName, p.firstName, p.middleName].join(' ').trim().length > 150) e.name = 'Не длиннее 150 знаков.';
    if (!p.firstName.trim()) e.first_name = 'Укажите имя.';
  } else if (step === 1) {
    if (!p.birthDate) e.birth_date = 'Укажите дату рождения.';
    else if (p.birthDate < '1920-01-01' || p.birthDate > today) e.birth_date = 'Проверьте дату рождения.';
    if (!p.sex) e.sex = 'Выберите пол.';
    if (!p.region) e.region = 'Выберите регион.';
  } else if (step === 2) {
    const f = d.identity;
    if (!f) e.identity = 'Приложите документ.';
    else if (!FILE_TYPES.includes(f.type)) e.identity = 'Нужен PDF, JPG или PNG.';
    // Снимок браузер ужимает сам перед отправкой; PDF уходит как есть.
    else if (f.type === 'application/pdf' && f.size > FILE_MAX) e.identity = 'Файл больше 4 МБ.';
  } else if (step === 3) {
    const a = d.account;
    if (!EMAIL.test(a.email.trim())) e.email = 'Укажите почту — ею входят в систему.';
    const phone = a.phone.replace(/[\s()-]/g, '');
    if (!phone) e.phone = 'Укажите телефон.';
    else if (!/^\+?\d{10,15}$/.test(phone)) e.phone = 'Телефон — цифрами, например +77011234567.';
    if (a.password.length < 8) e.password = 'Пароль — не короче 8 знаков.';
    else if (a.password !== a.confirmPassword) e.confirm_password = 'Пароли не совпадают.';
  } else {
    if (!d.consent) e.consent = 'Нужно согласие на обработку персональных данных.';
    if (!d.truthful) e.truthful = 'Подтвердите, что данные достоверны.';
  }
  return e;
}
