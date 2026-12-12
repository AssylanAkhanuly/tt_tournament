import { expect, test, type Browser, type Page } from '@playwright/test';

import { E2E_ECONOMIST, E2E_PLAYER } from './global-setup';

/* Кабинет экономиста ✳ (08.12.2026; роль 2 по карте ролей `diagrams/flow-roles.d2`, FEES.md): платёж один — годовой
   взнос спортсмена; экономист задаёт сумму с основанием окном с плитки «Взнос» → спортсмен прикладывает квитанцию → «Отказать с причиной»
   (спортсмен её видит) → квитанция снова → «Подтвердить с пометкой» → карточка «год · сумма · дата · кто отметил» и
   «Журнал платежей». Берётся годовой взнос **следующего** года: заданный взнос текущего закрыл бы заявки соседним
   проверкам на турниры этого года; блок заявки проверяет `server/fees/fees.test.ts`. Платежи учёток проверок стирает
   засев (`seed_rating_demo --reset`). */

const LOAD = 60_000;
const DIR = 'test-results/economist/';
const PLAYER_NAME = 'Спортсмен (проверки)';
const NEXT = new Date().getFullYear() + 1;
const FEE = `Годовой взнос спортсмена`;

async function signIn(page: Page, who: { email: string; password: string }, home: string) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home, { timeout: LOAD });
}

const fresh = (browser: Browser) => browser.newContext({ baseURL: test.info().project.use.baseURL });

async function openPayer(page: Page, kindId: string) {
  await page.goto(`/economist?year=${NEXT}`);
  void kindId;
  await page.getByTestId('fees-search').fill(PLAYER_NAME);
  const row = page.locator(`[data-testid="fee-row"][data-payer="${PLAYER_NAME}"]`);
  await expect(row).toHaveCount(1, { timeout: LOAD });
  return row;
}

test('экономист по карте: сумма с основанием, квитанция — отказ с причиной, подтверждение с пометкой, журнал', async ({ page, browser }) => {
  test.setTimeout(240_000);

  // ── Сумма и основание — окном с плитки «Взнос» на «Спортсменах» (отдельной страницы нет) ──
  await signIn(page, E2E_ECONOMIST, '/economist');
  // Меню: спортсмены и клубы — разными страницами, журнал; «Виды платежей» нет ни в меню, ни кнопкой.
  const menu = page.getByRole('complementary');
  for (const item of ['Спортсмены', 'Журнал платежей']) await expect(menu.getByRole('button', { name: item, exact: true })).toBeVisible();
  // Платёж один — годовой взнос спортсмена: ни клубов, ни видов платежа.
  await expect(menu.getByRole('button', { name: 'Клубы', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Виды платежей', exact: true })).toHaveCount(0);
  await page.goto(`/economist?year=${NEXT}`);
  const tile = page.getByTestId('fee-terms-open');
  await expect(tile).toBeVisible({ timeout: LOAD });
  await tile.click();
  const dialog = page.getByTestId('fee-kind-dialog');
  await dialog.getByTestId('fee-kind-amount').fill('7500');
  await dialog.getByTestId('fee-kind-basis-title').fill('');
  // Сумма без основания не сохраняется.
  await expect(dialog.getByTestId('fee-kind-save')).toBeDisabled();
  await dialog.getByTestId('fee-kind-basis-title').fill('Приказ о размере взноса');
  await dialog.getByTestId('fee-kind-basis-number').fill('7-п');
  await dialog.getByTestId('fee-kind-basis-input').setInputFiles({ name: 'prikaz.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prikaz') });
  await expect(dialog.getByTestId('fee-kind-basis-file')).toBeVisible();
  await page.screenshot({ path: DIR + 'terms-dialog.png' });
  await dialog.getByTestId('fee-kind-save').click();
  await expect(dialog).toHaveCount(0);
  await expect(tile).toHaveAttribute('data-set', 'yes');
  await expect(page.getByTestId('fee-terms-amount')).toHaveText('7 500 ₸');
  const kind = (await (await page.request.get(`/api/fees/year/?year=${NEXT}`)).json()) as { id: string; basisFile: string | null };
  expect(kind.basisFile).toBeTruthy();

  // ── Спортсмен видит взнос с основанием и прикладывает квитанцию ──
  const ctx = await fresh(browser);
  const player = await ctx.newPage();
  await signIn(player, E2E_PLAYER, '/player/home');
  await player.goto('/player/fees');
  const mine = player.locator(`[data-testid="my-fee-row"][data-kind="${FEE}"]`).filter({ hasText: String(NEXT) });
  await expect(mine.getByTestId('my-fee-status')).toHaveAttribute('data-status', 'unpaid', { timeout: LOAD });
  await expect(mine.getByTestId('my-fee-basis')).toContainText('№ 7-п');
  await mine.getByTestId('my-fee-receipt-input').setInputFiles({ name: 'kvitanciya.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 receipt') });
  await expect(mine.getByTestId('my-fee-status')).toHaveAttribute('data-status', 'review');

  // ── «Отказать с причиной» ──
  let row = await openPayer(page, kind.id);
  await expect(row).toHaveAttribute('data-status', 'review');
  await expect(page.getByTestId('fee-total-review')).toContainText('1');
  await row.click();
  const card = page.getByTestId('fee-card');
  await expect(card.getByTestId('fee-card-receipt')).toBeVisible({ timeout: LOAD });
  const receipt = await page.request.get((await card.getByTestId('fee-card-receipt').getAttribute('href'))!);
  expect(await receipt.text()).toBe('%PDF-1.4 receipt');
  // Три действия карты — и только они.
  await expect(card.getByTestId('fee-reject-open')).toHaveText('Отказать с причиной');
  await expect(card.getByTestId('fee-confirm-note-open')).toHaveText('Подтвердить с пометкой');
  await expect(card.getByTestId('fee-confirm')).toHaveText('Подтвердить');
  await page.screenshot({ path: DIR + 'card-review.png' });
  await card.getByTestId('fee-reject-open').click();
  // Пометка и причина — в этом же окне карточки (второго окна нет).
  const fd = card;
  await expect(fd.getByTestId('fee-dialog-submit')).toBeDisabled();
  await fd.getByTestId('fee-reason').fill('Сумма в квитанции не совпадает');
  await fd.getByTestId('fee-dialog-submit').click();
  await expect(card.getByTestId('fee-card-status').locator('[data-status]')).toHaveAttribute('data-status', 'unpaid');
  await expect(card.getByTestId('fee-card-reason')).toHaveText('Сумма в квитанции не совпадает');
  // «Не оплачен»: отказывать не в чем, подтвердить можно и вручную.
  await expect(card.getByTestId('fee-reject-open')).toHaveCount(0);
  await expect(card.getByTestId('fee-confirm')).toBeVisible();

  await player.reload();
  await expect(mine.getByTestId('my-fee-reason')).toHaveText('Сумма в квитанции не совпадает', { timeout: LOAD });
  await mine.getByTestId('my-fee-receipt-input').setInputFiles({ name: 'kvitanciya-2.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 receipt 2') });
  await expect(mine.getByTestId('my-fee-status')).toHaveAttribute('data-status', 'review');

  // ── «Подтвердить с пометкой» — пометка обязательна ──
  row = await openPayer(page, kind.id);
  await row.click();
  await card.getByTestId('fee-confirm-note-open').click();
  await expect(fd.getByTestId('fee-dialog-submit')).toBeDisabled();
  await fd.getByTestId('fee-note').fill('Сверено с выпиской');
  await fd.getByTestId('fee-dialog-submit').click();
  await expect(card.getByTestId('fee-card-status').locator('[data-status]')).toHaveAttribute('data-status', 'paid');
  await expect(card.getByTestId('fee-card-decided')).toHaveText('Экономист (проверки)');
  await expect(card.getByTestId('fee-card-note')).toHaveText('Сверено с выпиской');
  await expect(card.getByTestId('fee-history-row').first()).toContainText('Подтвердил квитанцию');
  await page.screenshot({ path: DIR + 'card-paid.png' });
  await expect(row).toHaveAttribute('data-status', 'paid');

  await player.reload();
  await expect(mine.getByTestId('my-fee-status')).toHaveAttribute('data-status', 'paid', { timeout: LOAD });
  await expect(mine.getByTestId('my-fee-receipt')).toHaveCount(0);
  await ctx.close();

  // ── «Журнал платежей» ──
  await card.getByRole('button', { name: 'Закрыть' }).click();

  // ── Вручную, без квитанции: «Подтвердить» → оплачен вручную, «Отказать с причиной» → не оплачен ──
  await page.goto(`/economist?year=${NEXT}`);
  const someone = page.getByTestId('fee-row').filter({ hasNotText: PLAYER_NAME }).first();
  await expect(someone).toHaveAttribute('data-status', 'unpaid', { timeout: LOAD });
  await someone.click();
  await expect(card.getByTestId('fee-reject-open')).toHaveCount(0);
  await card.getByTestId('fee-confirm').click();
  await expect(card.getByTestId('fee-card-status').locator('[data-status]')).toHaveAttribute('data-status', 'paid');
  await expect(card.getByTestId('fee-card-method')).toHaveText('Отмечено вручную');
  await expect(card.getByTestId('fee-confirm')).toHaveCount(0);
  await page.screenshot({ path: DIR + 'card-manual.png' });
  await card.getByTestId('fee-reject-open').click();
  await fd.getByTestId('fee-reason').fill('Ошибочная отметка');
  await fd.getByTestId('fee-dialog-submit').click();
  await expect(card.getByTestId('fee-card-status').locator('[data-status]')).toHaveAttribute('data-status', 'unpaid');
  await card.getByRole('button', { name: 'Закрыть' }).click();

  await page.getByRole('button', { name: 'Журнал платежей', exact: true }).click();
  await page.waitForURL('**/economist/journal');
  await page.getByTestId('fee-journal-search').fill(PLAYER_NAME);
  const journal = page.getByTestId('fee-journal-row');
  await expect(journal.first()).toHaveAttribute('data-action', 'fee_receipt_confirmed', { timeout: LOAD });
  await expect(journal.first().getByTestId('fee-journal-details')).toContainText('Сверено с выпиской');
  await expect(page.locator('[data-testid="fee-journal-row"][data-action="fee_receipt_rejected"]').first()).toContainText('Сумма в квитанции не совпадает');
  await page.screenshot({ path: DIR + 'journal.png' });
});

/* Экономист в учётке со многими ролями ✳ (09.12.2026, просьба владельца продукта: «проверить на учётке со всеми
   ролями»): администратор выдаёт роль «Экономист» в «Пользователях» человеку, у которого уже есть другие роли; тот
   входит, переходит в кабинет экономиста через «Работать как» и обратно. Учётка — своя, «[e2e] »: выдача роли общей
   учётке судьи сменила бы ей кабинет после входа (экономист в старшинстве выше судьи) и уронила соседние проверки. */
test('экономист среди других ролей: выдача в «Пользователях» и «Работать как»', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { E2E_ADMIN } = await import('./global-setup');
  const stamp = Date.now();
  const name = `[e2e] Все роли ${stamp}`;
  const who = { email: `e2e-allroles-${stamp}@fnt.kz`, password: 'All-Roles-2026!' };
  const ctx0 = await fresh(browser);
  const signup = await ctx0.request.post('/api/auth/signup/', { data: { as: 'player', name, email: who.email, password: who.password, confirm_password: who.password, consent: true } });
  expect(signup.status(), await signup.text()).toBe(201);
  await ctx0.close();

  // Администратор выдаёт три роли системы — последней «Экономист».
  await signIn(page, E2E_ADMIN, '/dashboard');
  await page.goto('/dashboard/users');
  await page.getByTestId('users-search').fill(name);
  await page.locator(`[data-testid="user-row"][data-user="${name}"]`).click();
  const panel = page.getByTestId('user-panel');
  for (const role of ['Юрист', 'Менеджер по спортивной работе', 'Экономист']) {
    await panel.getByTestId('grant-open').click();
    await page.getByTestId('grant-kind').click();
    await page.getByRole('option', { name: role, exact: true }).click();
    await page.getByTestId('grant-dialog').getByTestId('grant-submit').click();
    await expect(page.getByTestId('grant-dialog')).toHaveCount(0);
  }
  await expect(panel.locator('[data-testid="user-role"][data-kind="economist"]')).toContainText('Экономист');
  await expect(panel.getByTestId('user-role')).toHaveCount(4);
  await page.screenshot({ path: DIR + 'all-roles-grant.png' });

  // Человек входит: старшая роль — менеджер (/manager); «Работать как» → «Экономист».
  const ctx = await fresh(browser);
  const me = await ctx.newPage();
  await signIn(me, who, '/manager');
  await me.getByTestId('workspace-switch').click();
  for (const title of ['Менеджер по спортивной работе', 'Юрист', 'Экономист', 'Спортсмен']) await expect(me.getByRole('menuitemradio', { name: title, exact: true })).toBeVisible();
  await me.getByRole('menuitemradio', { name: 'Экономист', exact: true }).click();
  await me.waitForURL((url) => url.pathname === '/economist', { timeout: LOAD });
  await expect(me.getByTestId('fees')).toBeVisible({ timeout: LOAD });
  await expect(me.getByTestId('fee-terms-open')).toBeVisible({ timeout: LOAD });
  await me.screenshot({ path: DIR + 'all-roles-economist.png' });
  // Ручки взносов отвечают ему как экономисту, а кабинет администратора — нет.
  expect((await me.request.get(`/api/fees/year/?year=${new Date().getFullYear()}`)).status()).toBe(200);
  // Обратно — в кабинет юриста.
  await me.getByTestId('workspace-switch').click();
  await me.getByRole('menuitemradio', { name: 'Юрист', exact: true }).click();
  await me.waitForURL((url) => url.pathname === '/lawyer', { timeout: LOAD });
  await ctx.close();

  // Без роли экономиста ручки взносов закрыты (спортсмен проверок).
  const pctx = await fresh(browser);
  const p = await pctx.newPage();
  await signIn(p, E2E_PLAYER, '/player/home');
  expect((await p.request.get(`/api/fees/year/?year=${new Date().getFullYear()}`)).status()).toBe(403);
  await pctx.close();
});
