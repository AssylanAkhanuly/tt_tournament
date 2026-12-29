import { expect, test, type APIRequestContext, type Page, type Locator } from '@playwright/test';

import { E2E_ADMIN, E2E_CLUB_ADMIN } from './global-setup';

/* Заявка команды клубом ✳ (29.12.2026, LEAGUE.md «Заявка команды»): федерация заводит сезон с открытой регистрацией и лигу
   без взноса → администратор клуба заявляет команду (черновик), набирает состав и подаёт → федерация в «Командах» сезона
   возвращает с причиной → клуб видит её и подаёт снова → состав проверен, заявка принята → состав клубу больше не
   правится. Взнос и остальные роли — elnt.spec.ts. Всё «[e2e] » сносит засев. */

async function signIn(page: Page, who: { email: string; password: string }, home: string) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home);
}

async function api(request: APIRequestContext) {
  const r = await request.post('/api/auth/login/email/', { data: { email: E2E_ADMIN.email, password: E2E_ADMIN.password } });
  expect(r.status()).toBe(200);
}

/** «Заявка команды» по шагам: выбрать карточку с подписью, если такой шаг есть, и дальше ✳ 29.12.2026. */
async function choose(apply: Locator, step: string, label: string) {
  const cards = apply.getByTestId(`club-apply-${step}`);
  await expect(cards.or(apply.getByTestId('club-apply-division')).first()).toBeVisible();
  if (!(await cards.count())) return;
  await cards.getByRole('button', { name: label }).click();
  await apply.getByTestId('club-apply-next').click();
}

test('клуб заявляет команду и состав, федерация возвращает, клуб подаёт снова, федерация принимает', async ({ page, browser, request }) => {
  const stamp = Date.now();
  // Сезон с открытой регистрацией и лига — федерация, по API: экран сезона проверяет league.spec.ts.
  await api(request);
  const until = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const season = await (
    await request.post('/api/league/seasons/', { data: { year: 2026, name: `[e2e] Сезон клуба ${stamp}`, registration_until: until } })
  ).json();
  const league = `[e2e] Лига клуба ${stamp}`;
  const div = await request.post('/api/league/divisions/', {
    data: { season_id: season.id, gender: 'm', name: league, level: 100 + (stamp % 800) },
  });
  expect(div.status(), await div.text()).toBe(201);
  await request.patch(`/api/league/divisions/${(await div.json()).id}/`, { data: { fee: '0' } });

  // Клуб: кабинет «Команды» → «Заявить команду» в открытый сезон.
  await signIn(page, E2E_CLUB_ADMIN, '/club');
  await page.getByTestId('club-apply-open').click();
  const apply = page.getByTestId('club-apply');
  await choose(apply, 'season', season.name);
  await choose(apply, 'gender', 'Мужчины');
  await choose(apply, 'division', league);
  const teamName = `[e2e] Команда клуба ${stamp}`;
  await apply.getByTestId('club-apply-name').fill(teamName);
  await page.screenshot({ path: 'test-results/club/apply.png' });
  await apply.getByTestId('club-apply-next').click();
  await expect(apply.getByTestId('club-apply-players-candidate').first()).toBeVisible();
  // Чек — последним; у лиги без взноса этого шага нет. Игроков набирают на странице команды.
  if (await apply.getByTestId('club-apply-next').filter({ hasText: 'Далее' }).count()) await apply.getByTestId('club-apply-next').click();
  await apply.getByRole('button', { name: 'Создать заявку' }).click();
  await page.waitForURL(/\/club\/teams\/[0-9a-f-]{36}\/application$/);

  // Страница команды: черновик, подать нельзя, пока не набран состав.
  const card = page.getByTestId('team-application');
  await expect(card).toHaveAttribute('data-status', 'draft');
  await expect(page.getByTestId('team-submit')).toBeDisabled();
  const part = (name: string) => page.getByTestId('nav-sub').filter({ hasText: name }).click();
  await part('Игроки');
  await page.getByTestId('squad-add-open').click();
  await expect(page.getByTestId('squad-candidate').nth(2)).toBeVisible();
  const names = await page.getByTestId('squad-candidate').evaluateAll((els) => els.slice(0, 3).map((e) => e.getAttribute('data-name')!));
  for (const [i, name] of names.entries()) {
    await page.locator(`[data-testid="squad-candidate"][data-name="${name}"]`).click();
    await expect(page.getByTestId('squad-add')).toContainText(`${i + 1}/10`);
  }
  await page.getByTestId('squad-add-done').click();
  await expect(page.getByTestId('squad-member')).toHaveCount(3);
  await part('Данные');
  await page.getByTestId('team-submit').click();
  await expect(card).toHaveAttribute('data-status', 'submitted');
  // После подачи — только добавлять.
  await part('Игроки');
  await expect(page.getByTestId('squad-add-open')).toBeVisible();
  await expect(page.getByTestId('squad-remove')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/club/submitted.png' });
  await part('Данные');

  // Федерация: возврат без причины не проходит.
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, E2E_ADMIN, '/dashboard');
  await admin.goto(`/dashboard/league/seasons/${season.id}/teams`);
  const pending = admin.locator(`[data-testid="season-team-row"][data-name="${teamName}"]`);
  await expect(pending.getByTestId('team-status')).toHaveText('На проверке');
  await pending.click();
  const dialog = admin.getByTestId('team-dialog');
  await dialog.getByTestId('team-tab-players').click();
  await expect(dialog.getByTestId('squad-member')).toHaveCount(3);
  await dialog.getByTestId('team-tab-info').click();
  await dialog.getByTestId('team-reject').click();
  await expect(admin.getByTestId('team-return-dialog-submit')).toBeDisabled();
  await admin.getByTestId('team-reject-comment').fill('Нет тренера');
  await admin.getByTestId('team-return-dialog-submit').click();
  await expect(dialog.getByTestId('team-application')).toHaveAttribute('data-status', 'rejected');

  // Клуб: причина видна, «Подать снова».
  await page.reload();
  await expect(page.getByTestId('team-comment')).toContainText('Нет тренера');
  await page.getByTestId('team-submit').click();
  await expect(card).toHaveAttribute('data-status', 'submitted');

  // Состав проверен — взноса у лиги нет, заявка принята.
  await admin.reload();
  await pending.click();
  await dialog.getByTestId('team-accept').click();
  await expect(dialog.getByTestId('team-application')).toHaveAttribute('data-status', 'accepted');

  // Клуб: состав принятой заявки только смотреть.
  await page.reload();
  await expect(card).toHaveAttribute('data-status', 'accepted');
  await part('Игроки');
  await expect(page.getByTestId('squad-member')).toHaveCount(3);
  await expect(page.getByTestId('squad-add-open')).toHaveCount(0);
  await expect(page.getByTestId('squad-remove')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/club/accepted.png' });
});
