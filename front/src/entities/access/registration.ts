/* Регистрация спортсмена ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена») — транспорт и модель: сама регистрация
   формой с документом, своя карточка и исправление, очередь и решение технического специалиста. */

import type { RegistrationStatus } from '@/entities/session';
import { shrinkImage } from '@/shared/lib/shrinkImage';
import { useLoad } from '@/shared/lib/useLoad';

import { accountBody, type NewAccount } from './api';
import { request, send, type Raw } from './http';

export type Sex = 'm' | 'f';
export const SEX_LABEL: Record<Sex, string> = { m: 'Мужской', f: 'Женский' };

/** Что человек указывает о себе. ФИО — тремя полями ✳ 21.12.2026 (просьба владельца продукта); сервер хранит одной строкой. */
export type PersonalData = { lastName: string; firstName: string; middleName: string; birthDate: string | null; sex: Sex | null; region: string };

/** «Фамилия Имя Отчество» одной строкой — как её хранит сервер. */
export const fullName = (p: Pick<PersonalData, 'lastName' | 'firstName' | 'middleName'>) =>
  [p.lastName, p.firstName, p.middleName].map((x) => x.trim()).filter(Boolean).join(' ');

/** Строка ФИО — обратно в поля: первое слово — фамилия, второе — имя, остальное — отчество. */
export function splitName(name: string): Pick<PersonalData, 'lastName' | 'firstName' | 'middleName'> {
  const [lastName = '', firstName = '', ...rest] = name.trim().split(/\s+/);
  return { lastName, firstName, middleName: rest.join(' ') };
}

export type Registration = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  birthDate: string;
  sex: Sex;
  region: string;
  status: RegistrationStatus;
  statusLabel: string;
  /** Что исправить — у возвращённой. */
  comment: string;
  submittedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  fileUrl: string;
  filePdf: boolean;
};

export const REGISTRATION_TONE: Record<RegistrationStatus, 'warning' | 'danger' | 'success'> = { pending: 'warning', changes: 'danger', confirmed: 'success' };

/** Форма с файлом; снимок с телефона ужимается — тело запроса к серверу не больше 4,5 МБ. */
async function formOf(p: PersonalData, identity: File | null, truthful: boolean) {
  const form = new FormData();
  form.set('name', fullName(p));
  form.set('birth_date', p.birthDate ?? '');
  form.set('sex', p.sex ?? '');
  form.set('region', p.region);
  form.set('truthful', String(truthful));
  if (identity) form.set('identity', identity.type.startsWith('image/') ? await shrinkImage(identity) : identity);
  return form;
}

/** Зарегистрировать спортсмена или судью — теми же шагами ✳ 21.12.2026; ответ — учётка, сессия уже в куках. */
/** Представитель команды ЕЛНТ ✳ 29.12.2026: ФИО, вход и согласие — без документа. */
export function signupTeam(d: { personal: PersonalData; account: NewAccount; consent: boolean }) {
  return send<Raw>('/api/auth/signup/', 'POST', { as: 'team', name: fullName(d.personal), consent: d.consent, ...accountBody(d.account) });
}
export const addTeamRole = () => send<Raw>('/api/auth/signup/role/', 'POST', { as: 'team' });

export async function signup(d: { as: 'player' | 'referee'; personal: PersonalData; identity: File | null; account: NewAccount; consent: boolean; truthful: boolean }) {
  const form = await formOf(d.personal, d.identity, d.truthful);
  form.set('as', d.as);
  form.set('consent', String(d.consent));
  for (const [k, v] of Object.entries(accountBody(d.account))) form.set(k, v);
  return request<Raw>('/api/auth/signup/', { method: 'POST', body: form });
}

/** Заняты ли почта и телефон — ошибки полей, как у регистрации; свободны — пусто. */
export const checkAccountTaken = (a: NewAccount) => send<Record<string, string[]>>('/api/auth/signup/check/', 'POST', { email: a.email, phone: a.phone });

/** Добавить себе вторую роль — вошедшему ✳ 21.12.2026. Есть регистрация — только роль, регион судьи и согласие; нет —
 *  ещё данные и документ (`personal`). Ответ — учётка с новой ролью. */
export async function addRole(d: { as: 'player' | 'referee'; region: string; personal: PersonalData | null; identity: File | null; consent: boolean; truthful: boolean }) {
  const form = d.personal ? await formOf(d.personal, d.identity, d.truthful) : new FormData();
  form.set('as', d.as);
  form.set('consent', String(d.consent));
  if (d.region) form.set('region', d.region);
  return request<Raw>('/api/auth/signup/role/', { method: 'POST', body: form });
}

/** Регионы — с сервера, где стоит и проверка: спортсмену — ещё и страны СНГ, судье — только Казахстан. */
export const useSignupRegions = (as: 'player' | 'referee' = 'player') =>
  useLoad(async () => {
    const r = await request<{ regions: string[]; athlete_regions: string[] }>('/api/auth/signup/');
    return as === 'referee' ? r.regions : r.athlete_regions;
  }, 'signup-regions-' + as);

const MINE = '/api/auth/me/registration/';
export const useMyRegistration = () => useLoad(() => request<{ registration: Registration | null }>(MINE), 'my-registration');
export const resubmitRegistration = async (p: PersonalData, identity: File | null, truthful: boolean) =>
  request<{ registration: Registration }>(MINE, { method: 'POST', body: await formOf(p, identity, truthful) });

const ALL = '/api/auth/registrations/';
export const useRegistrations = () => useLoad(() => request<Registration[]>(ALL), 'registrations');

export type RegistrationDecision = { decision: 'confirm' } | { decision: 'changes'; comment: string };
/** Решение — по той подаче, что открыта: `submittedAt` сверяет сервер. */
export const decideRegistration = (r: Registration, d: RegistrationDecision) => send<{ ok: true }>(`${ALL}${r.id}/decide/`, 'POST', { ...d, submittedAt: r.submittedAt });
