import 'server-only';

import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

/* Пароли в формате Django ✳ (29.11.2026): `pbkdf2_sha256$<итераций>$<соль>$<хэш base64>` — им
   записаны все заведённые учётки, и после переноса они входят с прежним паролем. «Непригодный» пароль
   Django (`!…`, у учёток без входа) и пустой не подходят ни к чему. */

const ALGORITHM = 'pbkdf2_sha256';
const ITERATIONS = 870_000; // как у Django 5.1; проверка принимает любое число итераций из записи

export function checkPassword(raw: string, encoded: string | null): boolean {
  if (!encoded || encoded.startsWith('!')) return false;
  const [algorithm, iterations, salt, hash] = encoded.split('$');
  if (algorithm !== ALGORITHM || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = pbkdf2Sync(raw, salt, Number(iterations), expected.length, 'sha256');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const SALT_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function makePassword(raw: string): string {
  const bytes = randomBytes(22);
  const salt = Array.from(bytes, (b) => SALT_CHARS[b % SALT_CHARS.length]).join('');
  const hash = pbkdf2Sync(raw, salt, ITERATIONS, 32, 'sha256').toString('base64');
  return `${ALGORITHM}$${ITERATIONS}$${salt}$${hash}`;
}

/** Как `set_unusable_password()` Django: по такому паролю не войти. */
export const unusablePassword = () => '!' + randomBytes(30).toString('base64url').slice(0, 40);
