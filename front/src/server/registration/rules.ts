/* Правила регистрации спортсмена ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена») — чистые, без базы и запроса:
   что человек указывает о себе, какой файл документа принимается и что может решить технический специалист. */

import { localToday, type FieldErrors } from '../http/drf';
import { parseDate } from '../rating/ages';
import { ATHLETE_REGIONS } from '../rating/regions';

export type Status = 'pending' | 'changes' | 'confirmed';
export const STATUS_LABEL: Record<Status, string> = { pending: 'На проверке', changes: 'Нужны исправления', confirmed: 'Подтверждён' };
export const SEX_LABEL: Record<string, string> = { m: 'Мужской', f: 'Женский' };

export type Personal = { birthDate: string; sex: 'm' | 'f'; region: string };
export type Upload = { name: string; data: Uint8Array };
/** Принятый файл: имя нам не нужно — в нём бывают фамилия и ИИН, хранится только расширение. */
export type Identity = { ext: string; data: Uint8Array };

/** Отметка в форме (`true`) и в теле `multipart` (`"true"`). */
export const ticked = (v: unknown) => v === true || v === 'true';

/** Данные о себе и ошибки по полям. */
export function readPersonal(data: Record<string, unknown>, today = localToday()): { value: Personal | null; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const raw = String(data.birth_date ?? '').trim();
  const birthDate = raw ? parseDate(raw) : null;
  const sex = String(data.sex ?? '');
  const region = String(data.region ?? '').trim();
  if (!raw) errors.birth_date = ['Укажите дату рождения.'];
  // Границы — как у карточки рейтинга: 1920 год — наша защита от опечатки.
  else if (!birthDate || birthDate < '1920-01-01' || birthDate > today) errors.birth_date = ['Проверьте дату рождения.'];
  if (sex !== 'm' && sex !== 'f') errors.sex = ['Выберите пол.'];
  if (!ATHLETE_REGIONS.includes(region)) errors.region = ['Выберите регион.'];
  if (!ticked(data.truthful)) errors.truthful = ['Подтвердите, что данные достоверны.'];
  return { value: Object.keys(errors).length ? null : { birthDate: birthDate!, sex: sex as 'm' | 'f', region }, errors };
}

/** Предел — 4 МБ: тело запроса к функции Vercel не больше 4,5 МБ; снимок браузер ужимает сам (`shrinkImage`). */
export const FILE_MAX = 4 * 1024 * 1024;

const at = (d: Uint8Array, offset: number, text: string) => [...text].every((c, i) => d[offset + i] === c.charCodeAt(0));

/** Вид файла — по содержимому, а не по имени: переименованный файл документом не станет. */
export function extensionOf(d: Uint8Array): string | null {
  if (at(d, 0, '%PDF-')) return '.pdf';
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return '.jpg';
  if (d[0] === 0x89 && at(d, 1, 'PNG')) return '.png';
  if (at(d, 0, 'RIFF') && at(d, 8, 'WEBP')) return '.webp';
  return null;
}

export const MIME: Record<string, string> = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

export function readIdentity(file: Upload | null): { value: Identity | null; errors: FieldErrors } {
  const refuse = (text: string) => ({ value: null, errors: { identity: [text] } });
  if (!file || !file.data.length) return refuse('Приложите документ.');
  if (file.data.length > FILE_MAX) return refuse('Файл больше 4 МБ.');
  const ext = extensionOf(file.data);
  return ext ? { value: { ext, data: file.data }, errors: {} } : refuse('Нужен PDF, JPG или PNG.');
}

export type Decision = { decision: 'confirm' } | { decision: 'changes'; comment: string };

export function readDecision(data: Record<string, unknown>): Decision | { errors: FieldErrors } {
  if (data.decision === 'confirm') return { decision: 'confirm' };
  if (data.decision !== 'changes') return { errors: { decision: ['Неизвестное решение.'] } };
  const comment = String(data.comment ?? '').trim();
  if (!comment) return { errors: { comment: ['Напишите, что исправить.'] } };
  if (comment.length > 1000) return { errors: { comment: ['Не длиннее 1000 знаков.'] } };
  return { decision: 'changes', comment };
}
