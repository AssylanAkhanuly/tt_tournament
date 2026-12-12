import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN } from './global-setup';

/* Страница соревнования для гостя, отмена и перенос ✳ (30.11.2026; SITE.md «Страница соревнования»,
   TZ.md §4.3, flows/01 Э1.9).

   Черновик — 404 у гостя. После публикации гость видит название, даты и условия. Администратор переносит
   турнир окном «Отменить / перенести» — гость сразу видит новые даты (перенос — новая версия публикации), в
   журнале «Перенёс турнир». Затем отменяет с причиной — у гостя «Отменён» и причина, у администратора
   отметка на «Сведениях», кнопки больше нет. Турниры — «[e2e] », их сносит засев в global-setup. */

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

/** День через `days` от сегодня — `ГГГГ-ММ-ДД` по местному времени. */
const dayFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Набрать дату в поле `DateInput` (HeroUI DatePicker): сегменты по-русски — день, месяц, год. */
async function typeDate(page: Page, testId: string, iso: string) {
  const [y, m, d] = iso.split('-');
  const group = page.getByTestId(testId);
  await group.locator('[data-type="day"]').click();
  await page.keyboard.type(d + m + y);
}

test('черновик — 404; перенос виден гостю сразу; отмена — с причиной', async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const name = `[e2e] Соревнование ${Date.now()}`;
  const start = dayFromNow(20);

  await signIn(page, E2E_ADMIN);
  await page.waitForURL((url) => url.pathname === '/dashboard');
  const created = await page.request.post('/api/tournaments/', {
    data: { name, description: 'Личное первенство среди юниоров.', starts_at: `${start}T12:00:00+05:00`, ends_at: dayFromNow(22), format: 'single_elimination' },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  // Черновика нет: страница «не найдено» (код ответа — 200: корневой Suspense в app/layout.tsx начинает
  // поток раньше, чем страница скажет notFound — SITE.md «Известное»).
  await guest.goto(`/competitions/${id}`);
  await expect(guest.getByTestId('site-not-found')).toBeVisible();
  await expect(guest.getByTestId('site-competition')).toHaveCount(0);

  expect((await page.request.post(`/api/tournaments/${id}/publish/`, { data: {} })).status()).toBe(201);
  await guest.goto(`/competitions/${id}`);
  await expect(guest.getByTestId('site-page-title')).toHaveText(name);
  await expect(guest.getByTestId('competition-status')).toHaveAttribute('data-status', 'open');
  // Страница по образцу расписания NBA в X ✳ 10.12.2026: «Положение» — вкладкой.
  await guest.locator('[data-testid="competition-tab"][data-tab="about"]').click();
  await expect(guest.getByTestId('competition-description')).toContainText('Личное первенство среди юниоров.');
  await expect(guest.locator('[data-testid="competition-fact"][data-field="Система"]')).toContainText('До одного поражения');
  const before = await guest.getByTestId('competition-dates').textContent();
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/competition/guest.png', fullPage: true });
  // Ссылка «поделиться» без кабинета ведёт сюда же.
  // Клиентский переход случается до «load» — ждём только начала ответа.
  await guest.goto(`/tournaments/${id}`, { waitUntil: 'commit' });
  await guest.waitForURL(`**/competitions/${id}`);

  // Перенос — «⋯» в правом верхнем углу страницы турнира → «Перенести».
  await page.goto(`/dashboard/tournaments/${id}/info`);
  await page.getByTestId('page-corner').getByTestId('cancel-open').click();
  await page.getByTestId('cancel-menu-postpone').click();
  const dialog = page.getByTestId('cancel-dialog');
  await expect(dialog.getByTestId('cancel-submit')).toBeDisabled();
  const moved = dayFromNow(40);
  await typeDate(page, 'postpone-start', moved);
  await typeDate(page, 'postpone-end', dayFromNow(41));
  await dialog.getByTestId('cancel-reason').fill('Зал занят под другое мероприятие');
  await page.screenshot({ path: 'test-results/competition/postpone-dialog.png' });
  await dialog.getByTestId('cancel-submit').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('publication-bar')).toHaveAttribute('data-state', 'published');

  await guest.goto(`/competitions/${id}`);
  const after = await guest.getByTestId('competition-dates').textContent();
  expect(after).not.toBe(before);
  expect(after).toContain(String(Number(moved.slice(8, 10))));

  await page.goto('/dashboard/log');
  await expect(page.locator('[data-testid="log-row"][data-action="tournament_postponed"]').first()).toContainText(name);

  // Отмена — причина обязательна.
  await page.goto(`/dashboard/tournaments/${id}/info`);
  await page.getByTestId('cancel-open').click();
  await page.getByTestId('cancel-menu-cancel').click();
  await expect(dialog.getByTestId('cancel-submit')).toBeDisabled();
  await dialog.getByTestId('cancel-reason').fill('Объявлен траур');
  await dialog.getByTestId('cancel-submit').click();
  await expect(page.getByTestId('tournament-cancelled')).toContainText('Объявлен траур');
  await expect(page.getByTestId('cancel-open')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/competition/admin-cancelled.png' });

  await guest.goto(`/competitions/${id}`);
  await expect(guest.getByTestId('competition-status')).toHaveAttribute('data-status', 'cancelled');
  await expect(guest.getByTestId('competition-cancelled')).toHaveText('Соревнование отменено: Объявлен траур');
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/competition/guest-cancelled.png', fullPage: true });

  // Телефон: страница не шире экрана.
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.reload();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/competition/guest-phone.png', fullPage: true });

  // Журнал: «Отменил турнир» с причиной.
  await page.goto('/dashboard/log');
  const log = page.locator('[data-testid="log-row"][data-action="tournament_cancelled"]').first();
  await expect(log).toContainText(name);
  await expect(log).toContainText('Объявлен траур');
});
