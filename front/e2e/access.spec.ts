import { expect, test, type Browser, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_COACH } from './global-setup';
import { DOCUMENT, phoneFor, signupPlayer } from './signup';

/* Пользователи и роли, приглашения, регистрация, журнал действий ✳ (30.11.2026, flows/01 Э1.5, Э1.7,
   Э1.10, Э1.11; flows/00 Э0.5–Э0.7; ACCESS.md). Проверяется то, что сломается при поломке: роль из
   приглашения действительно открывает кабинет, выданная роль появляется в карточке и в журнале,
   отозванная — пропадает, выключенная учётка больше не входит, регистрация ведёт в кабинет своей роли.
   Люди и приглашения проверок — «[e2e] » в имени: их сносит засев в global-setup (строки журнала
   остаются — они не удаляются по правилу). */

const DIR = 'test-results/access/';

// Сценарии длинные (два браузера, несколько экранов), а первый запрос к ручке в `next dev` её ещё собирает.
test.describe.configure({ timeout: 120_000 });

/** Свой браузер без входа — с тем же адресом сервера, что у страниц проверок. */
const fresh = (browser: Browser) => browser.newContext({ baseURL: test.info().project.use.baseURL });

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname !== '/login');
}

async function pick(page: Page, testId: string, option: string) {
  await page.getByTestId(testId).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Выбор с поиском (`Picker search` — ComboBox): ввести начало и выбрать пункт. */
async function find(page: Page, testId: string, typed: string, option: string) {
  await page.getByTestId(testId).fill(typed);
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Учётка проверок через регистрацию — из отдельного контекста, чтобы не трогать сессию страницы. */
async function registered(browser: Browser, name: string, email: string, password: string) {
  const ctx = await fresh(browser);
  await signupPlayer(ctx.request, { name, email, password });
  await ctx.close();
}

test('приглашение: администратор выпускает ссылку, человек заводит вход и попадает в кабинет роли', async ({ page, browser }) => {
  const stamp = Date.now();
  const name = `[e2e] Приглашённая ${stamp}`;
  const email = `e2e-invite-${stamp}@fnt.kz`;

  await signIn(page, E2E_ADMIN);
  await page.getByRole('button', { name: 'Пользователи', exact: true }).click();
  await page.waitForURL('**/dashboard/users');
  // Учётка из засева видна в таблице с ролью и её областью.
  await page.getByTestId('users-search').fill('Старший тренер (проверки)');
  const coach = page.locator(`[data-testid="user-row"][data-user="Старший тренер (проверки)"]`);
  await expect(coach.getByTestId('user-row-role')).toHaveText([`Старший тренер региона · ${E2E_COACH.region}`]);
  await page.screenshot({ path: DIR + 'users.png' });

  await page.getByTestId('invite-open').click();
  const dialog = page.getByTestId('invite-dialog');
  await dialog.getByTestId('invite-name').fill(name);
  await dialog.getByTestId('invite-year').fill('1990');
  await dialog.getByTestId('invite-email').fill(email);
  await expect(dialog.getByTestId('invite-submit')).toBeDisabled();
  await pick(page, 'grant-kind', 'Тренер сборной');
  await pick(page, 'grant-age-group', 'Юноши');
  await page.screenshot({ path: DIR + 'invite-form.png' });
  await dialog.getByTestId('invite-submit').click();
  const link = await dialog.getByTestId('invite-link').inputValue();
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]{32}$/);
  await page.screenshot({ path: DIR + 'invite-link.png' });
  await dialog.getByRole('button', { name: 'Готово' }).click();

  // Приглашённый — в своём браузере, без входа.
  const guest = await fresh(browser);
  const invited = await guest.newPage();
  await invited.goto(link);
  const card = invited.getByTestId('invite-card');
  await expect(card).toContainText(name);
  await expect(card).toContainText('Тренер сборной · Юноши');
  await expect(card).toContainText('Администратор федерации (проверки)');
  await invited.getByLabel('Пароль', { exact: true }).fill('Invite-2026!');
  await invited.getByLabel('Пароль ещё раз').fill('Invite-2027!');
  await invited.getByTestId('invite-accept').click();
  await expect(invited.getByTestId('error-confirm')).toHaveText('Пароли не совпадают.');
  await invited.getByLabel('Пароль ещё раз').fill('Invite-2026!');
  await invited.screenshot({ path: DIR + 'invite-accept.png' });
  await invited.getByTestId('invite-accept').click();
  await invited.waitForURL((url) => url.pathname.startsWith('/national'));

  // Ссылка одноразовая: повторно открытая — «уже принято».
  const again = await (await fresh(browser)).newPage();
  await again.goto(link);
  await expect(again.getByTestId('invite-closed')).toHaveText('Приглашение уже принято');
  await guest.close();

  // У администратора — принято, и человек в таблице с ролью приглашения.
  await page.goto('/dashboard/users?view=invitations');
  await expect(page.locator(`[data-testid="invitation-row"][data-name="${name}"]`)).toHaveAttribute('data-state', 'accepted');
  await page.screenshot({ path: DIR + 'invitations.png' });
  await page.goto('/dashboard/users');
  await page.getByTestId('users-search').fill(name);
  await expect(page.locator(`[data-testid="user-row"][data-user="${name}"]`).getByTestId('user-row-role')).toHaveText(['Тренер сборной · Юноши']);
});

test('карточка пользователя: выдать и отозвать роль, выключить учётку — и всё это в журнале по человеку', async ({ page, browser }) => {
  const stamp = Date.now();
  const name = `[e2e] Карточка ${stamp}`;
  const who = { email: `e2e-card-${stamp}@fnt.kz`, password: 'Card-2026!' };
  await registered(browser, name, who.email, who.password);

  await signIn(page, E2E_ADMIN);
  await page.goto('/dashboard/users');
  await page.getByTestId('users-search').fill(name);
  await page.locator(`[data-testid="user-row"][data-user="${name}"]`).click();
  const panel = page.getByTestId('user-panel');
  await expect(panel.getByTestId('user-panel-name')).toHaveText(name);
  await expect(panel.getByTestId('user-role')).toHaveCount(1);
  await expect(panel.getByTestId('user-role').first()).toHaveAttribute('data-kind', 'player');

  // Выдать: старший тренер региона — регион обязателен, без него «Выдать» не нажимается.
  await panel.getByTestId('grant-open').click();
  const grant = page.getByTestId('grant-dialog');
  await pick(page, 'grant-kind', 'Старший тренер региона');
  await expect(grant.getByTestId('grant-submit')).toBeDisabled();
  await find(page, 'grant-region', 'Алма', 'Алматы');
  await page.screenshot({ path: DIR + 'grant.png' });
  await grant.getByTestId('grant-submit').click();
  await expect(grant).toHaveCount(0);
  await expect(panel.locator('[data-testid="user-role"][data-kind="regional_head_coach"]')).toContainText('Старший тренер региона · Алматы');
  await expect(panel.locator('[data-testid="user-role"][data-kind="regional_head_coach"]')).toContainText('Администратор федерации (проверки)');

  // Ту же роль второй раз сервер не выдаёт — окно остаётся с его ответом.
  await panel.getByTestId('grant-open').click();
  await pick(page, 'grant-kind', 'Старший тренер региона');
  await find(page, 'grant-region', 'Алма', 'Алматы');
  await grant.getByTestId('grant-submit').click();
  await expect(grant.getByTestId('grant-error')).toHaveText('Такая роль у человека уже есть.');
  await grant.getByRole('button', { name: 'Отмена' }).click();

  // Отозвать «Спортсмена».
  await panel.locator('[data-testid="user-role"][data-kind="player"]').getByTestId('role-revoke').click();
  await page.getByTestId('user-confirm-submit').click();
  await expect(panel.locator('[data-testid="user-role"][data-kind="player"]')).toHaveCount(0);
  await expect(panel.getByTestId('user-role')).toHaveCount(1);

  // Выключить учётку: вход больше не пускает.
  await panel.getByTestId('user-toggle-active').click();
  await page.getByTestId('user-confirm-submit').click();
  await expect(panel.getByTestId('user-panel-inactive')).toBeVisible();
  await page.screenshot({ path: DIR + 'user-panel.png' });
  const outsider = await fresh(browser);
  const login = await outsider.request.post('/api/auth/login/email/', { data: who });
  expect(login.status()).toBe(401);
  await outsider.close();
  await expect(page.locator(`[data-testid="user-row"][data-user="${name}"]`)).toHaveAttribute('data-active', 'no');

  // «Действия по человеку» — журнал с отбором по нему, новые сверху.
  await panel.getByTestId('user-log-open').click();
  await page.waitForURL('**/dashboard/log?person=*');
  await expect(page.getByTestId('log-person')).toContainText(name);
  const rows = page.getByTestId('log-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveAttribute('data-action', 'account_deactivated');
  await expect(rows.nth(1)).toHaveAttribute('data-action', 'role_revoked');
  await expect(rows.nth(1).getByTestId('log-before')).toHaveText('Спортсмен');
  await expect(rows.nth(2)).toHaveAttribute('data-action', 'role_granted');
  await expect(rows.nth(2).getByTestId('log-after')).toHaveText('Старший тренер региона · Алматы');
  await expect(rows.nth(2)).toContainText('Администратор федерации (проверки)');
  await expect(rows.nth(3)).toHaveAttribute('data-action', 'registered');
  await page.screenshot({ path: DIR + 'log-person.png' });

  // «Тип» → «Роли»: остаются только выдача и отзыв.
  await page.getByTestId('filters-open').click();
  await page.getByRole('menuitem', { name: /Тип/ }).click();
  await page.getByRole('menuitemradio', { name: 'Роли' }).or(page.getByRole('menuitem', { name: 'Роли' })).click();
  await expect(rows).toHaveCount(2);
  await expect(page.locator('[data-testid="log-row"]:not([data-category="roles"])')).toHaveCount(0);

  // Отбор по человеку снимается — видны и чужие записи.
  await page.getByRole('button', { name: 'Снять отбор по человеку' }).click();
  await expect(page.getByTestId('log-person')).toHaveCount(0);
  await expect(rows.first()).toBeVisible();
  await page.screenshot({ path: DIR + 'log.png' });
});

test('регистрация: судья с регионом попадает в кабинет судьи, спортсмен — в свой', async ({ browser }) => {
  const stamp = Date.now();
  const ctx = await fresh(browser);
  const page = await ctx.newPage();
  await page.goto('/login');
  // Одна ссылка на входе, судья выбирается на самой регистрации ✳ 13.12.2026.
  await page.getByTestId('register-links').getByRole('link', { name: 'Регистрация' }).click();
  await page.waitForURL('**/register');
  await page.getByTestId('register-as-referee').click();
  await expect(page.getByTestId('register-form')).toHaveAttribute('data-as', 'referee');
  // Судья — теми же шагами, что спортсмен ✳ 21.12.2026: данные, документ, вход.
  await page.getByLabel('Фамилия', { exact: true }).fill('[e2e]');
  await page.getByLabel('Имя', { exact: true }).fill(`[e2e] Судья ${stamp}`.slice(6));
  await page.getByTestId('register-submit').click();
  await page.getByTestId('register-birth').getByRole('spinbutton').first().click();
  await page.keyboard.type('02051990');
  await pick(page, 'register-sex', 'Женский');
  await find(page, 'register-region', 'Караганд', 'Карагандинская область');
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-steps')).toHaveAttribute('data-step', '2');
  // Шаг проверяется на месте ✳ 21.12.2026: без файла дальше не пустит и скажет почему.
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('error-identity')).toHaveText('Приложите документ.');
  await expect(page.getByTestId('register-steps')).toHaveAttribute('data-step', '2');
  await page.getByTestId('identity-input').setInputFiles(DOCUMENT);
  await page.getByTestId('register-submit').click();
  await page.getByLabel('Эл. почта').fill(`e2e-ref-${stamp}@fnt.kz`);
  await page.getByLabel('Телефон').fill(phoneFor(`e2e-ref-${stamp}@fnt.kz`));
  await page.getByLabel('Пароль', { exact: true }).fill('Referee-2026!');
  await page.getByLabel('Пароль ещё раз').fill('Referee-2026!');
  await page.getByTestId('register-submit').click();
  await page.getByTestId('register-consent').click();
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('register-truthful-error')).toHaveText('Подтвердите, что данные достоверны.');
  await page.getByTestId('register-truthful').click();
  await expect(page.getByTestId('register-truthful-error')).toHaveCount(0);
  await page.screenshot({ path: DIR + 'register-referee.png' });
  await page.getByTestId('register-submit').click();
  await page.waitForURL((url) => url.pathname.startsWith('/referee'));
  await expect(page.getByTestId('registration-notice')).toHaveAttribute('data-status', 'pending');
  await ctx.close();

  const ctx2 = await fresh(browser);
  const athlete = await ctx2.newPage();
  await athlete.goto('/register');
  await expect(athlete.getByTestId('register-form')).toHaveAttribute('data-as', 'player');
  await athlete.getByLabel('Фамилия', { exact: true }).fill('[e2e]');
  await athlete.getByLabel('Имя', { exact: true }).fill(`[e2e] Спортсмен ${stamp}`.slice(6));
  await athlete.getByTestId('register-submit').click();
  await athlete.getByTestId('register-birth').getByRole('spinbutton').first().click();
  await athlete.keyboard.type('14032008');
  await pick(athlete, 'register-sex', 'Мужской');
  await find(athlete, 'register-region', 'Караганд', 'Карагандинская область');
  await athlete.getByTestId('register-submit').click();
  await athlete.getByTestId('identity-input').setInputFiles(DOCUMENT);
  await athlete.getByTestId('register-submit').click();
  await athlete.getByLabel('Эл. почта').fill(`e2e-ath-${stamp}@fnt.kz`);
  await athlete.getByLabel('Телефон').fill(phoneFor(`e2e-ath-${stamp}@fnt.kz`));
  await athlete.getByLabel('Пароль', { exact: true }).fill('short');
  await athlete.getByLabel('Пароль ещё раз').fill('short');
  await athlete.getByTestId('register-submit').click();
  await expect(athlete.getByTestId('error-password')).toHaveText('Пароль — не короче 8 знаков.');
  await athlete.getByLabel('Пароль', { exact: true }).fill('Athlete-2026!');
  await athlete.getByLabel('Пароль ещё раз').fill('Athlete-2026!');
  await athlete.getByTestId('register-submit').click();
  await athlete.getByTestId('register-consent').click();
  await athlete.getByTestId('register-truthful').click();
  await athlete.screenshot({ path: DIR + 'register-athlete.png' });
  await athlete.getByTestId('register-submit').click();
  await athlete.waitForURL((url) => url.pathname.startsWith('/player'));
  await ctx2.close();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('пользователи и журнал: таблица в одну колонку, карточка — панелью снизу', async ({ page }) => {
    await signIn(page, E2E_ADMIN);
    await page.goto('/dashboard/users');
    await page.getByTestId('users-search').fill('Старший тренер (проверки)');
    const row = page.locator('[data-testid="user-row"][data-user="Старший тренер (проверки)"]');
    await expect(row.getByTestId('user-row-role')).toHaveText([`Старший тренер региона · ${E2E_COACH.region}`]);
    await expect(page.getByTestId('invite-open')).toBeVisible();
    await page.screenshot({ path: DIR + 'phone-users.png' });
    await row.click();
    await expect(page.getByTestId('user-panel')).toHaveAttribute('data-sheet', 'yes');
    await expect(page.getByTestId('user-panel').getByTestId('user-role')).toHaveCount(1);
    await page.screenshot({ path: DIR + 'phone-user-panel.png' });
    await page.goto('/dashboard/log');
    await expect(page.getByTestId('log-row').first()).toBeVisible();
    await page.screenshot({ path: DIR + 'phone-log.png' });
  });
});
