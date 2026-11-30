import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_PLAYER } from './global-setup';

/* Публикация турнира ✳ (30.11.2026, решения владельца продукта; TZ.md §4.3): публикуют из календаря одной
   кнопкой на все турниры, что ждёт публикации, видно цветом метки в календаре и отметкой в таблице; у самого
   турнира сведений о публикации нет.

   Администратор заводит турнир — это черновик: спортсмен его не видит, в таблице он «Не опубликован», у
   «Опубликовать» над календарём есть число. Панель — названия того, что ждёт публикации, комментарий и
   «Опубликовать»; после — версия 1 (ручка публикаций). Правка после публикации ждёт: отметка «Изменён»,
   спортсмен видит прежнее название, пока не опубликуют версию 2. Турнир — «[e2e] », его сносит засев в
   global-setup. */

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

test('черновик → публикация из календаря → правка ждёт → версия 2; спортсмен видит опубликованное', async ({ page, browser }, info) => {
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
  const versions = async () =>
    ((await (await page.request.get(`/api/tournaments/${id}/publications/`)).json()) as { versions: { version: number; note: string }[] }).versions;

  // Спортсмен — во втором окне: черновика для него нет.
  const athlete = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await signIn(athlete, E2E_PLAYER);
  await athlete.waitForURL((url) => url.pathname.startsWith('/player'));
  expect((await athlete.request.get(`/api/tournaments/${id}/`)).status()).toBe(404);

  const mark = (name: string) => page.getByTestId('tournament-table-row').filter({ hasText: name }).getByTestId('tournament-unpublished');
  const publishFromCalendar = async (name: string, note?: string) => {
    await page.goto('/dashboard?view=table');
    await page.getByTestId('calendar-publish-open').click();
    const panel = page.getByTestId('calendar-publish-panel');
    await expect(panel.getByTestId('calendar-publish-item').filter({ hasText: name })).toBeVisible();
    if (note) await panel.getByTestId('calendar-publish-note').fill(note);
    await page.screenshot({ path: `test-results/publication/calendar-${note ? 'first' : 'next'}.png` });
    await panel.getByTestId('calendar-publish-submit').click();
    await expect(panel.getByTestId('calendar-publish-item').filter({ hasText: name })).toHaveCount(0);
    await page.keyboard.press('Escape');
  };

  // Черновик помечен, кнопка над календарём включена; публикация — версия 1 с комментарием.
  await page.goto('/dashboard?view=table');
  await expect(mark(first)).toHaveText('Не опубликован');
  await expect(page.getByTestId('calendar-publish-open')).toBeEnabled();
  await publishFromCalendar(first, 'Положение утверждено');
  await expect(mark(first)).toHaveCount(0);
  expect((await versions())[0]).toMatchObject({ version: 1, note: 'Положение утверждено' });

  // У турнира кнопки публикации и сведений о версиях нет.
  await page.goto(`/dashboard/tournaments/${id}/info`);
  await expect(page.getByTestId('publication-bar')).toHaveAttribute('data-state', 'published');
  await expect(page.getByTestId('publication-open')).toHaveCount(0);

  // Спортсмен видит версию 1.
  await athlete.goto(`/player/tournaments/${id}`);
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(first);

  // Правка после публикации: отметка «Изменён», спортсмену — прежнее название.
  const edited = await page.request.patch(`/api/tournaments/${id}/update/`, { data: { name: second } });
  expect(edited.status(), await edited.text()).toBe(200);
  await page.goto('/dashboard?view=table');
  await expect(mark(second)).toHaveText('Изменён');
  await athlete.reload();
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(first);

  // Версия 2 из календаря — спортсмен видит новое название.
  await publishFromCalendar(second);
  expect((await versions())[0]).toMatchObject({ version: 2 });
  await athlete.reload();
  await expect(athlete.getByTestId('tournament-about').getByRole('heading', { level: 1 })).toHaveText(second);
});
