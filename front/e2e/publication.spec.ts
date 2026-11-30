import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_PLAYER } from './global-setup';

/* Публикация турнира и её версии ✳ (30.11.2026, решение владельца продукта; TZ.md §4.3).

   Администратор заводит турнир — это черновик: спортсмен его не видит. «Опубликовать» на «Сведениях»
   открывает панель с тем, что уйдёт в версию, и комментарием; после публикации — «Версия 1».
   Правка после публикации ждёт: администратор видит «Есть неопубликованные изменения» и строку
   «было → стало», спортсмен — прежнее название, пока не опубликуют версию 2. Турнир — «[e2e] », его
   сносит засев в global-setup. */

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

test('черновик → версия 1 → правка ждёт → версия 2; спортсмен видит опубликованное', async ({ page, browser }, info) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const first = `[e2e] Публикация ${stamp}`;
  const second = `[e2e] Публикация ${stamp} (правка)`;

  await signIn(page, E2E_ADMIN);
  await page.waitForURL((url) => url.pathname === '/dashboard');
  const created = await page.request.post('/api/tournaments/', {
    data: { name: first, starts_at: new Date().toISOString(), format: 'single_elimination' },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  // Спортсмен — во втором окне: черновика для него нет.
  const athlete = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await signIn(athlete, E2E_PLAYER);
  await athlete.waitForURL((url) => url.pathname.startsWith('/player'));
  expect((await athlete.request.get(`/api/tournaments/${id}/`)).status()).toBe(404);

  // Черновик: «Опубликовать» — панель с первой публикацией, комментарий, версия 1.
  await page.goto(`/dashboard/tournaments/${id}/info`);
  const bar = page.getByTestId('publication-bar');
  await expect(bar).toHaveAttribute('data-state', 'draft');
  await expect(bar.getByTestId('publication-status')).toHaveText('Черновик');
  await bar.getByTestId('publication-open').click();
  const panel = page.getByTestId('publication-panel');
  await expect(panel.getByTestId('publication-pending').locator('[data-field="name"]')).toContainText(first);
  await panel.getByTestId('publication-note').fill('Положение утверждено');
  await page.screenshot({ path: 'test-results/publication/draft-panel.png' });
  await panel.getByTestId('publication-submit').click();
  const v1 = panel.locator('[data-testid="publication-version"][data-version="1"]');
  await expect(v1).toContainText('Положение утверждено');
  await expect(panel.getByTestId('publication-submit')).toHaveCount(0);
  await expect(bar).toHaveAttribute('data-state', 'published');
  await expect(bar.getByTestId('publication-status')).toContainText('Версия 1');
  await page.keyboard.press('Escape');

  // Спортсмен видит версию 1 на странице турнира в своём кабинете.
  await athlete.goto(`/player/tournaments/${id}`);
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(first);
  await expect(athlete.getByTestId('publication-status')).toContainText('Версия 1');

  // Правка после публикации: администратору — живое название и «было → стало», спортсмену — прежнее.
  const edited = await page.request.patch(`/api/tournaments/${id}/update/`, { data: { name: second } });
  expect(edited.status(), await edited.text()).toBe(200);
  await page.reload();
  await expect(bar).toHaveAttribute('data-state', 'changed');
  await expect(bar.getByTestId('publication-dirty')).toBeVisible();
  await bar.getByTestId('publication-open').click();
  const change = panel.getByTestId('publication-pending').locator('[data-field="name"]');
  await expect(change).toContainText(first);
  await expect(change).toContainText(second);
  await page.screenshot({ path: 'test-results/publication/pending.png' });
  await athlete.reload();
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(first);

  // Версия 2 — спортсмен видит новое название, в истории у него обе версии.
  await panel.getByTestId('publication-submit').click();
  await expect(panel.locator('[data-testid="publication-version"][data-version="2"] [data-field="name"]')).toContainText(second);
  await expect(bar.getByTestId('publication-status')).toContainText('Версия 2');
  await athlete.reload();
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(second);
  await athlete.getByTestId('publication-open').click();
  await expect(athlete.getByTestId('publication-version')).toHaveCount(2);
  await expect(athlete.getByTestId('publication-submit')).toHaveCount(0);
  await athlete.screenshot({ path: 'test-results/publication/athlete-history.png' });
});
