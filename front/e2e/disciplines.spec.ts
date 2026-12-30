import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN } from './global-setup';

/* Парный и командный турнир ✳ (30.12.2026; ENGINE.md «Сделано: разряд…», ADMISSION.md «Пары и команды»).

   Администратор заводит турнир с разрядом «Парный» и «Командный» окном «Новый турнир», добавляет стороны окном «Добавить»
   и видит их карточками; правила состава сервер держит отказом. */

const SHOTS = 'test-results/disciplines';

async function create(page: Page, discipline: string, name: string) {
  await page.goto('/dashboard');
  await page.getByTestId('tournament-create-open').click();
  const form = page.getByTestId('tournament-create');
  const next = form.getByTestId('tournament-create-next');
  await form.locator('[data-testid="tournament-kind-card"][data-name="Турнир"]').click();
  await next.click();
  await form.locator(`[data-testid="tournament-events-card"][data-name="${discipline}"]`).click();
  await next.click();
  await form.getByRole('textbox', { name: 'Название' }).fill(name);
  await next.click();
  await page.waitForURL(/\/dashboard\/tournaments\/[0-9a-f-]{36}\/info$/);
  // Разряд показывает выбор в углу страницы; строки в «Сведениях» нет ✳ (31.12.2026).
  await expect(page.getByTestId('event-switch')).toContainText(discipline.split(',')[0]);
  return new URL(page.url()).pathname.split('/')[3];
}

async function pick(page: Page, n: number) {
  const people = page.getByTestId('sides-builder').getByRole('option');
  for (let i = 0; i < n; i++) await people.nth(i).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(E2E_ADMIN.email);
  await page.getByLabel('Пароль').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === '/dashboard');
});

test('парный: две пары за один раз, трое в паре — отказ, в рейтинг не включить', async ({ page }) => {
  const id = await create(page, 'Парный', `[e2e] Пары ${Date.now()}`);
  await page.goto(`/dashboard/tournaments/${id}/players`);
  await page.getByTestId('roster-add-side').click();
  await expect(page.getByTestId('roster-submit')).toBeDisabled();
  await pick(page, 2);
  await page.getByTestId('side-more').click();
  await expect(page.getByTestId('side-done')).toHaveCount(1);
  await pick(page, 2);
  await page.screenshot({ path: `${SHOTS}/pairs.png` });
  await page.getByTestId('roster-submit').click();
  await expect(page.getByTestId('participant-side')).toHaveCount(2);

  const url = `/api/tournaments/${id}/`;
  const rows = (await (await page.request.get(url + 'participants/')).json()) as { members: { id: string }[] }[];
  expect(rows.map((r) => r.members.length)).toEqual([2, 2]);
  const three = await page.request.post(url + 'participants/', { data: { user_ids: [...rows[0].members, rows[1].members[0]].map((m) => m.id) } });
  expect([three.status(), (await three.json()).detail]).toEqual([400, 'В паре — двое.']);
  const again = await page.request.post(url + 'participants/', { data: { user_ids: [rows[0].members[0].id, rows[1].members[0].id] } });
  expect(again.status()).toBe(400);
  const rated = await page.request.patch(url + 'update/', { data: { is_rating: true } });
  expect(await rated.json()).toEqual({ is_rating: ['В рейтинг идут только одиночные турниры.'] });
});

test('командный: без названия не добавить, на карточке название и игроки', async ({ page }) => {
  const id = await create(page, 'Командный', `[e2e] Команды ${Date.now()}`);
  await page.goto(`/dashboard/tournaments/${id}/players`);
  await page.getByTestId('roster-add-side').click();
  await pick(page, 3);
  await expect(page.getByTestId('roster-submit')).toBeDisabled();
  await page.getByTestId('side-title').fill('Алматы');
  await page.getByTestId('roster-submit').click();
  const card = page.getByTestId('participant-side');
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-name', 'Алматы');
  await expect(card.locator('[data-count="3"]')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/team.png` });
});
