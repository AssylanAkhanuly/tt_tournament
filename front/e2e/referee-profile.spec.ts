import { expect, test } from '@playwright/test';

import { E2E_ADMIN, E2E_REFEREE } from './global-setup';

/* Своя карточка судьи ✳ (30.11.2026, flows/00j Э0.8): «Профиль» в меню человека кабинета судьи ведёт на
   `/referee/profile` — тот же вид, что у администратора на `/people/<id>` (шапка, показатели, «История
   судейства»); «Изменить данные» на шапке — фото и контакты (`/referee/data`). Учётку проверок судьи не
   правим (ею входят соседние проверки) — правит своя «[e2e] » учётка судьи регистрацией. */

test.use({ actionTimeout: 15_000 });

test('судья: своя карточка из меню человека, история судейства, переход к правке данных', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(E2E_REFEREE.email);
  await page.getByLabel('Пароль').fill(E2E_REFEREE.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((u) => u.pathname === '/referee');

  await page.getByTestId('side-person').click();
  await page.getByTestId('person-profile').click();
  await page.waitForURL((u) => u.pathname === '/referee/profile');
  const card = page.getByTestId('referee-profile');
  await expect(card.getByTestId('member-name')).toContainText('Судья');
  // Засев назначает учётку проверок судьёй демо-чемпионата — строка в истории и турнир в показателях.
  // «История судейства» — плиткой профиля, ведёт на свою страницу (она же — пункт меню).
  expect(Number((await page.getByTestId('profile-section-history-value').textContent())?.trim())).toBeGreaterThanOrEqual(1);
  await page.getByTestId('profile-section-history').click();
  await page.waitForURL('**/referee/history');
  const row = page.getByTestId('referee-history-row').filter({ hasText: '[demo] Чемпионат Республики Казахстан' });
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('data-position', 'referee');
  await page.goto('/referee/profile');
  await page.screenshot({ path: 'test-results/referee-profile/profile.png' });

  await page.getByTestId('profile-edit-data').click();
  await page.waitForURL((u) => u.pathname === '/referee/data');
  await expect(page.getByTestId('contacts-email')).toHaveValue(E2E_REFEREE.email);
  await expect(page.getByTestId('my-data-name')).toHaveText('Судья (проверки)');
  await page.getByTestId('page-back').click();
  await page.waitForURL((u) => u.pathname === '/referee/profile');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card).toBeVisible();
  await page.screenshot({ path: 'test-results/referee-profile/profile-phone.png' });
});

test('судья меняет себе телефон — сохранено и в журнале под ролью «Судья»', async ({ page, request }) => {
  test.setTimeout(60_000);
  const stamp = Date.now();
  const email = `e2e-ref-${stamp}@fnt.kz`;
  const r = await page.request.post('/api/auth/signup/', {
    data: { as: 'referee', name: `[e2e] Судья данных ${stamp}`, email, password: 'E2e-Ref-2026', confirm_password: 'E2e-Ref-2026', consent: true, region: 'Алматы' },
  });
  expect(r.status(), await r.text()).toBe(201);
  const { id } = (await r.json()) as { id: string };

  await page.goto('/referee/data');
  await expect(page.getByTestId('contacts-email')).toHaveValue(email);
  await expect(page.getByTestId('contacts-phone')).toHaveValue('');
  await page.getByTestId('contacts-phone').fill('8 701 abc');
  await page.getByTestId('contacts-save').click();
  await expect(page.getByTestId('contacts-phone-error')).toHaveText('Телефон — цифрами, например +77011234567.');
  const phone = '+7701' + String(stamp).slice(-7);
  await page.getByTestId('contacts-phone').fill(phone);
  await page.getByTestId('contacts-save').click();
  await expect(page.getByTestId('contacts-saved')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/referee-profile/data-phone.png', fullPage: true });

  expect((await request.post('/api/auth/login/email/', { data: E2E_ADMIN })).status()).toBe(200);
  const log = (await (await request.get(`/api/audit/?person=${id}`)).json()) as {
    results: { action: string; actor: { role: string }; details: { label: string; before: string | null; after: string | null }[] }[];
  };
  const entry = log.results.find((e) => e.action === 'contacts_changed')!;
  expect(entry.actor.role).toBe('referee');
  expect(entry.details).toEqual([{ label: 'Телефон', before: null, after: phone }]);
});
