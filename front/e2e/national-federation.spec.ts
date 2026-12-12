import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_COACH, E2E_NATIONAL_COACH } from './global-setup';

/* Рапорты в федерации ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»). Старший тренер региона подаёт
   рапорт на сбор, главный тренер согласует (ручками — раздела рапортов у штаба нет с 22.11.2026), рапорт
   уходит в федерацию: администратор открывает лист, возвращает автору с комментарием — автор видит его в
   истории; доработанный и снова согласованный администратор принимает; сводный рапорт по сбору называет
   спортсмена. Десктоп и телефон. Спортсмены и мероприятия «[e2e] » сносит засев. */

const DIR = 'test-results/national-federation/';
/** Снимок после того, как панель доехала: она выезжает с анимацией. */
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: DIR + name });
};
const iso = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function signIn(browser: Browser, account: { email: string; password: string }, home: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(account.email);
  await page.getByLabel('Пароль').fill(account.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home);
  return page;
}

async function apiAs(request: APIRequestContext, account: { email: string; password: string }) {
  const r = await request.post('/api/auth/login/email/', { data: { email: account.email, password: account.password } });
  expect(r.status()).toBe(200);
}

async function approve(request: APIRequestContext, id: string) {
  await apiAs(request, E2E_NATIONAL_COACH);
  const r = await request.post(`/api/national/reports/${id}/decide/`, { data: { decision: 'approve' } });
  expect(r.status(), await r.text()).toBe(200);
}

test('рапорт в федерации: возврат автору, приём, сводный рапорт', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const athlete = `[e2e] Командируемый ${stamp}`;
  const camp = `[e2e] УТС федерации ${stamp}`;

  await apiAs(request, E2E_ADMIN);
  expect((await request.post('/api/rating/athletes/', { data: { name: athlete, sex: 'm', region: E2E_COACH.region, birth_year: 2009 } })).status()).toBe(201);
  await apiAs(request, E2E_NATIONAL_COACH);
  const ev = await request.post('/api/national/events/', { data: { kind: 'camp', title: camp, city: 'Щучинск', starts_on: iso(20), ends_on: iso(30) } });
  expect(ev.status()).toBe(201);
  await apiAs(request, E2E_COACH);
  const cand = ((await (await request.get('/api/national/reports/candidates/?q=' + stamp)).json()) as { id: string; name: string }[]).find((c) => c.name === athlete)!;
  const rep = await request.post('/api/national/reports/', {
    data: { event_id: ((await ev.json()) as { id: string }).id, age_group: 'junior', text: 'Прошу командировать на сбор', athlete_ids: [cand.id] },
  });
  expect(rep.status(), await rep.text()).toBe(201);
  const id = ((await rep.json()) as { id: string }).id;
  await approve(request, id);

  // Администратор: рапорт пришёл, лист с составом, возврат автору с комментарием.
  const admin = await signIn(browser, E2E_ADMIN, '/dashboard');
  // В меню «Рапортов» нет ✳ (09.12.2026) — страница по адресу.
  await expect(admin.getByRole('button', { name: 'Рапорты', exact: true })).toHaveCount(0);
  await admin.goto('/dashboard/reports');
  const row = admin.locator(`[data-testid="fed-report-row"][data-event="${camp}"]`);
  await expect(row).toHaveAttribute('data-status', 'approved');
  await shot(admin, 'inbox.png');
  await row.click();
  const drawer = admin.getByTestId('fed-report-drawer');
  await expect(drawer.getByTestId('report-athletes')).toContainText(athlete);
  await expect(drawer.locator('[data-testid="report-history-row"]').last()).toHaveAttribute('data-action', 'approved');
  await shot(admin, 'sheet.png');
  await drawer.getByTestId('fed-return-open').click();
  const back = admin.getByTestId('fed-return');
  await expect(back.getByRole('button', { name: 'Вернуть', exact: true })).toBeDisabled();
  await back.getByTestId('fed-return-comment').fill('Нет приказа региона о командировании');
  await back.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(row).toHaveAttribute('data-status', 'returned');

  // Автор видит возврат федерации с комментарием и может доработать.
  const coach = await signIn(browser, E2E_COACH, '/coach');
  await coach.goto('/coach/reports');
  const mine = coach.locator(`[data-testid="report-row"][data-event="${camp}"]`);
  await expect(mine).toHaveAttribute('data-status', 'returned');
  await mine.click();
  const fedBack = coach.locator('[data-testid="report-history-row"][data-action="fed_returned"]');
  await expect(fedBack).toContainText('Возвращён федерацией на доработку');
  await expect(fedBack).toContainText('Нет приказа региона о командировании');
  await expect(coach.getByTestId('report-resubmit-open')).toBeVisible();
  await shot(coach, 'author-returned.png');

  // Доработан и снова согласован — администратор принимает.
  await apiAs(request, E2E_COACH);
  expect((await request.patch(`/api/national/reports/${id}/`, { data: { text: 'Прошу командировать, приказ приложен' } })).status()).toBe(200);
  await approve(request, id);
  await admin.reload();
  await expect(row).toHaveAttribute('data-status', 'approved');
  await row.click();
  await expect(drawer.getByTestId('report-text-view')).toHaveText('Прошу командировать, приказ приложен');
  await drawer.getByTestId('fed-receive').click();
  await expect(drawer).toHaveCount(0);
  await expect(row).toHaveAttribute('data-status', 'received');

  // Отбор «Ждут приёма» принятый прячет, «Приняты» — показывает.
  const pick = async (label: string) => {
    await admin.getByTestId('filters-open').click();
    await admin.getByRole('menuitem', { name: /Состояние/ }).click();
    await admin.getByRole('menuitemradio', { name: label }).or(admin.getByRole('menuitem', { name: label })).click();
  };
  await pick('Ждут приёма');
  await expect(row).toHaveCount(0);
  await pick('Приняты');
  await expect(row).toHaveAttribute('data-status', 'received');

  // Сводный рапорт по сбору: спортсмен в группе юношей, основание — принятый рапорт.
  // Подпункты «Рапортов» ушли из меню вместе с ним ✳ (09.12.2026) — сводный рапорт по адресу.
  await admin.goto('/dashboard/reports?view=summary');
  const sum = admin.locator(`[data-testid="summary-row"][data-event="${camp}"]`);
  await expect(sum.getByTestId('summary-count')).toHaveText('1');
  await shot(admin, 'summary.png');
  await sum.click();
  const sheet = admin.getByTestId('summary-sheet');
  await expect(sheet.locator('[data-testid="summary-group"][data-group="junior"] [data-testid="summary-athlete"]')).toHaveAttribute('data-name', athlete);
  await expect(sheet.locator('[data-testid="summary-report"]')).toHaveAttribute('data-status', 'received');
  await shot(admin, 'summary-sheet.png');

  // Прошедшие — сбора впереди там нет.
  await admin.keyboard.press('Escape');
  await admin.getByTestId('filters-open').click();
  await admin.getByRole('menuitem', { name: /Период/ }).click();
  await admin.getByRole('menuitemradio', { name: 'Прошедшие' }).or(admin.getByRole('menuitem', { name: 'Прошедшие' })).click();
  await expect(sum).toHaveCount(0);

  // Телефон: одна колонка, лист — панелью снизу.
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.goto('/dashboard/reports');
  await expect(row).toHaveAttribute('data-status', 'received');
  await shot(admin, 'inbox-phone.png');
  await row.click();
  await expect(drawer.getByTestId('report-athletes')).toContainText(athlete);
  await expect(drawer.getByTestId('fed-receive')).toHaveCount(0);
  await shot(admin, 'sheet-phone.png');
  await admin.goto('/dashboard/reports?view=summary');
  await sum.click();
  await expect(admin.getByTestId('summary-sheet')).toContainText(athlete);
  await shot(admin, 'summary-phone.png');
});
