import { expect, test, type APIRequestContext, type Browser, type Page, type Locator } from '@playwright/test';

import {
  E2E_ADMIN, E2E_CLUB_COACH, E2E_CLUB_HEAD, E2E_COMPETITIONS_MANAGER, E2E_LAWYER, E2E_REGION_CHAIR, E2E_REGION_REFEREE, E2E_SPORTS_MANAGER,
} from './global-setup';

/* Кабинеты ролей 3–4, 15, 23–25 ✳ (30.11.2026, ACCESS.md «Кабинеты ролей»):
   1. администратор выдаёт новые роли на «Пользователях» — у каждой своя область;
   2. менеджеры-наблюдатели: обзор, календарь, турнир только смотреть — кнопок записи нет, сервер запись не
      принимает;
   3. председатель судейской коллегии региона: судьи региона, карточка своего судьи, наряд регионального старта;
   4. руководитель клуба заявляет команду и выдаёт доступ тренеру к ней; тренер видит команду, состав и
      карточку игрока; снятый доступ закрывает команду;
   5. юрист загружает новую версию шаблона — её скачивает кто угодно.
   Всё «[e2e] » сносит засев в global-setup. */

/** «Заявка команды» по шагам: выбрать карточку с подписью, если такой шаг есть, и дальше ✳ 29.12.2026. */
async function choose(apply: Locator, step: string, label: string) {
  const cards = apply.getByTestId(`club-apply-${step}`);
  await expect(cards.or(apply.getByTestId('club-apply-division')).first()).toBeVisible();
  if (!(await cards.count())) return;
  await cards.getByRole('button', { name: label }).click();
  await apply.getByTestId('club-apply-next').click();
}

test.describe.configure({ timeout: 180_000 });

/** Первая загрузка экрана и его ручек в `next dev` (webpack во второй копии репозитория) — до десятков секунд. */
const LOAD = 60_000;

const DIR = 'test-results/role-cabinets/';
const fresh = (browser: Browser) => browser.newContext({ baseURL: test.info().project.use.baseURL });

async function signIn(page: Page, who: { email: string; password: string }, home: string) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home);
}

async function adminApi(request: APIRequestContext) {
  const r = await request.post('/api/auth/login/email/', { data: { email: E2E_ADMIN.email, password: E2E_ADMIN.password } });
  expect(r.status(), await r.text()).toBe(200);
}

async function pick(page: Page, testId: string, option: string) {
  await page.getByTestId(testId).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Турнир «[e2e] » через API администратора: сегодня, с регионом и уровнем; опубликован. */
async function tournament(request: APIRequestContext, name: string, patch: Record<string, unknown> = {}) {
  const r = await request.post('/api/tournaments/', { data: { name, starts_at: new Date().toISOString(), format: 'single_elimination' } });
  expect(r.status(), await r.text()).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  if (Object.keys(patch).length) {
    const u = await request.patch(`/api/tournaments/${id}/update/`, { data: patch });
    expect(u.status(), await u.text()).toBe(200);
  }
  const p = await request.post(`/api/tournaments/${id}/publish/`, { data: {} });
  expect(p.status(), await p.text()).toBe(201);
  return id;
}

test('администратор выдаёт новые роли: область — у каждой своя', async ({ page }) => {
  await signIn(page, E2E_ADMIN, '/dashboard');
  await page.goto('/dashboard/users');
  await page.getByTestId('users-search').fill('Юрист (проверки)');
  await page.locator('[data-testid="user-row"][data-user="Юрист (проверки)"]').click();
  const panel = page.getByTestId('user-panel');
  await expect(panel.locator('[data-testid="user-role"][data-kind="lawyer"]')).toContainText('Юрист');
  await panel.getByTestId('grant-open').click();
  const grant = page.getByTestId('grant-dialog');
  // Председатель коллегии региона — с регионом, руководитель клуба — с клубом, менеджер — без области.
  await pick(page, 'grant-kind', 'Председатель судейской коллегии региона');
  await expect(grant.getByTestId('grant-region')).toBeVisible();
  await expect(grant.getByTestId('grant-submit')).toBeDisabled();
  await pick(page, 'grant-kind', 'Руководитель клуба');
  await expect(grant.getByTestId('grant-club')).toBeVisible();
  await expect(grant.getByTestId('grant-region')).toHaveCount(0);
  await pick(page, 'grant-kind', 'Менеджер по организации соревнований');
  await expect(grant.getByTestId('grant-club')).toHaveCount(0);
  await expect(grant.getByTestId('grant-submit')).toBeEnabled();
  await page.screenshot({ path: DIR + 'grant.png' });
  await grant.getByRole('button', { name: 'Отмена' }).click();
});

test('менеджеры-наблюдатели: обзор, календарь, турнир только смотреть', async ({ page, request, browser }) => {
  await adminApi(request);
  const name = `[e2e] Наблюдение ${Date.now()}`;
  const id = await tournament(request, name, { city: 'Астана', region: 'Астана' });

  await signIn(page, E2E_SPORTS_MANAGER, '/manager');
  await expect(page.getByTestId('manager-overview')).toBeVisible({ timeout: LOAD });
  // Сегодняшний турнир — в «Сегодня идут», и счётчик не нулевой.
  const running = page.getByTestId('overview-running');
  await expect(running.locator(`[data-testid="overview-tournament"][data-name="${name}"]`)).toBeVisible();
  expect(Number(await page.getByTestId('overview-today').locator('span').nth(1).textContent())).toBeGreaterThan(0);
  await page.screenshot({ path: DIR + 'manager-overview.png' });

  // Турнир из обзора — «Сведения» на чтение: ни «Опубликовать», ни «Отменить».
  await running.locator(`[data-testid="overview-tournament"][data-name="${name}"]`).click();
  await page.waitForURL(`**/manager/tournaments/${id}/info`);
  await expect(page.getByTestId('brigade-desk')).toBeVisible();
  await expect(page.getByTestId('tournament-overview')).toBeVisible();
  await expect(page.getByTestId('cancel-open')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Опубликовать' })).toHaveCount(0);
  await page.screenshot({ path: DIR + 'manager-tournament.png' });

  // «Спортсмены» — без «Добавить»; «Судьи» — коллегия и заявки, тоже без кнопок.
  await page.goto(`/manager/tournaments/${id}/players?view=table`);
  await expect(page.getByTestId('participants')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Добавить' })).toHaveCount(0);
  await page.goto(`/manager/tournaments/${id}/referees?tab=applications`);
  await expect(page.getByTestId('applications')).toBeVisible();
  await expect(page.getByTestId('tournament-settings')).toHaveCount(0);

  // Запись сервер не принимает, даже если её отправить мимо экрана.
  const add = await page.request.post(`/api/tournaments/${id}/participants/`, { data: { user_id: '00000000-0000-0000-0000-000000000000' } });
  expect(add.status()).toBe(403);
  const rename = await page.request.patch(`/api/tournaments/${id}/update/`, { data: { name: 'Чужое' } });
  expect(rename.status()).toBe(403);

  // Рейтинг — лист в кабинете, без «Добавить спортсмена».
  await page.goto('/manager/rating');
  await expect(page.getByLabel('Рейтинг-лист')).toBeVisible();
  await page.getByTestId('rating-more').click();
  await expect(page.getByTestId('rating-export')).toBeVisible();
  await expect(page.getByTestId('athlete-open')).toHaveCount(0);
  await expect(page.getByTestId('rating-import')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Менеджер по соревнованиям — тот же кабинет, своя подпись роли; телефон.
  const ctx = await fresh(browser);
  const phone = await ctx.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await signIn(phone, E2E_COMPETITIONS_MANAGER, '/manager');
  await expect(phone.getByTestId('manager-overview')).toBeVisible();
  await expect(phone.getByTestId('tab-bar')).toBeVisible();
  await phone.screenshot({ path: DIR + 'manager-phone.png' });
  await ctx.close();
});

test('председатель коллегии региона: судьи региона, карточка, наряд регионального старта', async ({ page, request }) => {
  await adminApi(request);
  const name = `[e2e] Первенство Улытау ${Date.now()}`;
  await tournament(request, name, { level: 'region', region: E2E_REGION_CHAIR.region, city: 'Жезказган' });

  await signIn(page, E2E_REGION_CHAIR, '/region-referees');
  const table = page.getByTestId('region-referees');
  await expect(table).toHaveAttribute('data-region', E2E_REGION_CHAIR.region, { timeout: LOAD });
  const row = page.locator(`[data-testid="region-referee"][data-name="${E2E_REGION_REFEREE.name}"]`);
  await expect(row).toBeVisible();
  // Судья без региона учёта (засев «Судья (проверки)») в список не попадает.
  await expect(page.locator('[data-testid="region-referee"][data-name="Судья (проверки)"]')).toHaveCount(0);
  await page.screenshot({ path: DIR + 'region-referees.png' });

  // Карточка своего судьи — та же, что у всех.
  await row.click();
  await expect(page.getByTestId('referee-profile')).toBeVisible({ timeout: LOAD });
  await page.screenshot({ path: DIR + 'region-referee-card.png' });

  // Наряд: региональный старт своего региона — поставить судью и снять.
  await page.goto('/region-referees/brigades');
  const card = page.locator(`[data-testid="region-brigade"][data-name="${name}"]`);
  await expect(card).toHaveAttribute('data-editable', 'true', { timeout: LOAD });
  await card.getByTestId('brigade-add-open').click();
  const dialog = page.getByTestId('brigade-add');
  await dialog.getByTestId('brigade-add-referee').fill('Улытау');
  await page.getByRole('option', { name: E2E_REGION_REFEREE.name, exact: true }).click();
  await dialog.getByText('Главный судья соревнований').click();
  await page.screenshot({ path: DIR + 'region-brigade-add.png' });
  await dialog.getByTestId('brigade-add-submit').click();
  await expect(dialog).toHaveCount(0);
  const member = card.locator(`[data-testid="brigade-member"][data-name="${E2E_REGION_REFEREE.name}"]`);
  await expect(member).toContainText('Главный судья соревнований');
  await page.screenshot({ path: DIR + 'region-brigades.png' });

  // В «Судьях региона» он теперь назначен на этот старт.
  await page.goto('/region-referees');
  await expect(page.locator(`[data-testid="region-referee"][data-name="${E2E_REGION_REFEREE.name}"]`).getByTestId('referee-current')).toContainText(name);

  await page.goto('/region-referees/brigades');
  await card.locator(`[data-testid="brigade-member"][data-name="${E2E_REGION_REFEREE.name}"]`).getByTestId('brigade-remove').click();
  await page.getByTestId('brigade-remove-ok').click();
  await expect(card.getByTestId('brigade-member')).toHaveCount(0);
});

test('руководитель клуба заявляет команду и допускает тренера; тренер видит команду и игрока', async ({ page, request, browser }) => {
  const stamp = Date.now();
  await adminApi(request);
  const until = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const season = await (await request.post('/api/league/seasons/', { data: { year: 2026, name: `[e2e] Сезон руководителя ${stamp}`, registration_until: until } })).json();
  const league = `[e2e] Лига руководителя ${stamp}`;
  const div = await request.post('/api/league/divisions/', { data: { season_id: season.id, gender: 'm', name: league, level: 100 + (stamp % 800) } });
  expect(div.status(), await div.text()).toBe(201);

  // «Организация»: очередь — сезон без заявки клуба.
  await signIn(page, E2E_CLUB_HEAD, '/club-head');
  await expect(page.getByTestId('club-head-overview')).toHaveAttribute('data-club', E2E_CLUB_HEAD.club, { timeout: LOAD });
  await expect(page.getByTestId('org-queue')).toContainText(season.name);
  await page.screenshot({ path: DIR + 'club-head-overview.png' });

  // «Команды» — та же заявка, что у администратора клуба.
  await page.goto('/club-head/teams');
  await page.getByTestId('club-apply-open').click();
  const apply = page.getByTestId('club-apply');
  await choose(apply, 'season', season.name);
  await choose(apply, 'gender', 'Мужчины');
  await choose(apply, 'division', league);
  const teamName = `[e2e] Команда руководителя ${stamp}`;
  await apply.getByTestId('club-apply-name').fill(teamName);
  await apply.getByTestId('club-apply-next').click();
  await expect(apply.getByTestId('club-apply-players-candidate').first()).toBeVisible();
  // Чек — последним; у лиги без взноса этого шага нет. Игроков набирают на странице команды.
  if (await apply.getByTestId('club-apply-next').filter({ hasText: 'Далее' }).count()) await apply.getByTestId('club-apply-next').click();
  await apply.getByRole('button', { name: 'Создать заявку' }).click();
  const card = page.getByTestId('team-dialog');
  await expect(card.getByTestId('team-application')).toHaveAttribute('data-status', 'draft');
  await card.getByRole('button', { name: 'Закрыть' }).click();
  await expect(page.locator(`[data-testid="club-head-team"][data-name="${teamName}"]`)).toBeVisible();
  await page.screenshot({ path: DIR + 'club-head-teams.png' });

  // Игрок в составе — федерация, по API.
  const teams = (await (await page.request.get('/api/league/my/')).json()) as { teams: { id: string; name: string }[] };
  const teamId = teams.teams.find((t) => t.name === teamName)!.id;
  const athlete = await request.post('/api/rating/athletes/', { data: { name: `[e2e] Игрок клуба ${stamp}`, region: 'Астана', sex: 'm', birth_date: '2008-05-01' } });
  expect(athlete.status(), await athlete.text()).toBe(201);
  const athleteId = ((await athlete.json()) as { user_id: string }).user_id;
  const member = await request.post(`/api/league/teams/${teamId}/members/`, { data: { user_id: athleteId } });
  expect(member.status(), await member.text()).toBe(201);

  // «Сотрудники»: выдать тренеру доступ к этой команде по почте.
  await page.goto('/club-head/staff');
  await page.getByTestId('staff-grant-open').click();
  const grant = page.getByTestId('staff-grant');
  await grant.getByTestId('staff-contact').fill(E2E_CLUB_COACH.email);
  await expect(grant.getByTestId('staff-kind')).toContainText('Тренер клуба');
  await grant.locator(`[data-testid="staff-team"][data-name="${teamName}"]`).click();
  await page.screenshot({ path: DIR + 'club-head-grant.png' });
  await grant.getByTestId('staff-grant-submit').click();
  await expect(grant).toHaveCount(0);
  const row = page.locator(`[data-testid="staff-row"][data-name="${E2E_CLUB_COACH.name}"]`);
  await expect(row).toHaveAttribute('data-kind', 'club_coach');
  await expect(row.getByTestId('staff-row-teams')).toHaveText(teamName);
  await page.screenshot({ path: DIR + 'club-head-staff.png' });

  // Тренер: «Мои команды» → состав → карточка игрока.
  const ctx = await fresh(browser);
  const coach = await ctx.newPage();
  await signIn(coach, E2E_CLUB_COACH, '/club-coach');
  await expect(coach.locator(`[data-testid="coach-team"][data-name="${teamName}"]`)).toBeVisible({ timeout: LOAD });
  await expect(coach.getByTestId('coach-team')).toHaveCount(1);
  await coach.screenshot({ path: DIR + 'club-coach-teams.png' });
  await coach.locator(`[data-testid="coach-team"][data-name="${teamName}"]`).click();
  await coach.locator(`[data-testid="coach-player"][data-name="[e2e] Игрок клуба ${stamp}"]`).click({ timeout: LOAD });
  await expect(coach.getByTestId('player-profile')).toBeVisible({ timeout: LOAD });
  await coach.screenshot({ path: DIR + 'club-coach-player.png' });
  await coach.setViewportSize({ width: 390, height: 844 });
  await coach.goto(`/club-coach/teams/${teamId}`);
  await expect(coach.getByTestId('coach-player')).toHaveCount(1);
  await coach.screenshot({ path: DIR + 'club-coach-phone.png' });

  // Руководитель снимает доступ — команда тренеру закрыта.
  await row.getByTestId('staff-revoke').click();
  await page.getByTestId('staff-revoke-ok').click();
  await expect(row).toHaveCount(0);
  const after = await coach.request.get(`/api/organization/coach/teams/${teamId}/`);
  expect(after.status()).toBe(403);
  await ctx.close();
});

test('юрист загружает новую версию шаблона — действующую скачивает любой', async ({ page, browser }) => {
  await signIn(page, E2E_LAWYER, '/lawyer');
  await expect(page.getByTestId('template-row')).toHaveCount(4, { timeout: LOAD });
  const consent = page.locator('[data-testid="template-row"][data-kind="pd_consent"]');
  const fileName = `[e2e] soglasie-${Date.now()}.pdf`;
  await consent.getByTestId('template-file').setInputFiles({ name: fileName, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
  await expect(consent.getByTestId('template-current')).toHaveText(fileName);
  await page.screenshot({ path: DIR + 'lawyer-templates.png' });
  await consent.getByTestId('template-versions-open').click();
  await expect(page.getByTestId('template-versions').locator('[data-testid="template-version"][data-current="true"]')).toContainText(fileName);
  await page.screenshot({ path: DIR + 'lawyer-versions.png' });

  // Гость скачивает действующую версию.
  const ctx = await fresh(browser);
  const list = (await (await ctx.request.get('/api/legal/templates/')).json()) as { kind: string; current: { id: string; name: string } | null }[];
  const current = list.find((t) => t.kind === 'pd_consent')!.current!;
  expect(current.name).toBe(fileName);
  const file = await ctx.request.get(`/api/legal/templates/versions/${current.id}/file/`);
  expect(file.status()).toBe(200);
  expect(await file.text()).toBe('%PDF-1.4 e2e');
  // Загрузить гость не может.
  const refused = await ctx.request.post('/api/legal/templates/pd_consent/', { multipart: { file: { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') } } });
  expect(refused.status()).toBe(401);
  await ctx.close();
});
