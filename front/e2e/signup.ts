import { expect, request as api, test, type APIRequestContext } from '@playwright/test';

import { E2E_TECHNICIAN } from './global-setup';

/* Регистрация спортсмена запросом ✳ (20.12.2026): с датой рождения, полом, регионом и документом — сервер без них
   учётку не заводит. Вход остаётся в контексте запроса. */

/** Однопиксельный PNG — вместо снимка документа. */
export const DOCUMENT = {
  name: 'document.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
};

/** Свой номер на каждую учётку проверок: телефон при регистрации обязателен и не повторяется ✳ 21.12.2026. */
export const phoneFor = (email: string) => '+7' + String([...email].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1e10, 7)).padStart(10, '0');

export async function signupPlayer(request: APIRequestContext, who: { name: string; email: string; password: string }, as: 'player' | 'referee' = 'player'): Promise<{ id: string }> {
  const r = await request.post('/api/auth/signup/', {
    multipart: {
      as, name: who.name, email: who.email, phone: phoneFor(who.email), password: who.password, confirm_password: who.password,
      birth_date: '2008-03-14', sex: 'm', region: 'Алматы', consent: 'true', truthful: 'true', identity: DOCUMENT,
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()) as { id: string };
}

/** Судья регистрируется теми же шагами и с документом ✳ 21.12.2026. */
export const signupReferee = (request: APIRequestContext, who: { name: string; email: string; password: string }) => signupPlayer(request, who, 'referee');

/** Подтвердить регистрацию от имени технического специалиста: до этого в турниры спортсмена не добавить. */
export async function confirmPlayer(id: string) {
  const technician = await api.newContext({ baseURL: test.info().project.use.baseURL });
  expect((await technician.post('/api/auth/login/email/', { data: E2E_TECHNICIAN })).status()).toBe(200);
  const all = (await (await technician.get('/api/auth/registrations/')).json()) as { id: string; submittedAt: string }[];
  const submittedAt = all.find((r) => r.id === id)?.submittedAt;
  const r = await technician.post(`/api/auth/registrations/${id}/decide/`, { data: { decision: 'confirm', submittedAt } });
  expect(r.status(), await r.text()).toBe(200);
  await technician.dispose();
}
