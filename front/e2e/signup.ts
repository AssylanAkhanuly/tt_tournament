import { expect, type APIRequestContext } from '@playwright/test';

/* Регистрация спортсмена запросом ✳ (20.12.2026): с датой рождения, полом, регионом и документом — сервер без них
   учётку не заводит. Вход остаётся в контексте запроса. */

/** Однопиксельный PNG — вместо снимка документа. */
export const DOCUMENT = {
  name: 'document.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
};

export async function signupPlayer(request: APIRequestContext, who: { name: string; email: string; password: string }): Promise<{ id: string }> {
  const r = await request.post('/api/auth/signup/', {
    multipart: {
      as: 'player', name: who.name, email: who.email, password: who.password, confirm_password: who.password,
      birth_date: '2008-03-14', sex: 'm', region: 'Алматы', consent: 'true', truthful: 'true', identity: DOCUMENT,
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()) as { id: string };
}
