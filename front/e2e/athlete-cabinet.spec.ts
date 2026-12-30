import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_PLAYER, E2E_REFEREE } from './global-setup';
import { confirmPlayer, signupPlayer } from './signup';

/* Кабинет спортсмена ✳ (30.11.2026, flows/14 Э14.3–Э14.6, Э14.9).

   1. Заявка на открытый турнир со страницы турнира: отказ допуска (пол) — причиной в полосе; после правки
      условий — «Подать заявку», «Заявка подана», «Отозвать заявку» с подтверждением.
   2. «Мой матч»: следующий матч — стол, время, соперник; судья стола стартует и записывает партию — матч
      «Идёт» со счётом по партиям; на телефоне — та же карточка.
   3. «Аналитика»: турнир вручную с двумя матчами (сильный соперник обыгран, равному проиграно) —
      показатели, полосы по силе соперника и строка турнира сходятся; строка ведёт на турнир.
   4. «Изменение данных»: с шапки профиля — контакты (чужая почта отбита под полем, своя сохраняется и
      видна после перезагрузки), фото с обрезкой; изменение — в журнале действий.

   Турниры — «[e2e] », спортсмены аналитики и правки — свои «[e2e] » учётки регистрацией: их сносит засев,
   и рейтинг-лист чужими строками не засоряется. Готовит данные API-сессия администратора. */

test.use({ actionTimeout: 15_000 });

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

async function adminApi(request: APIRequestContext) {
  const r = await request.post('/api/auth/login/email/', { data: E2E_ADMIN });
  expect(r.status(), await r.text()).toBe(200);
}

/** Своя учётка спортсмена «[e2e] » — регистрацией; сессия ложится в куки страницы. */
async function registerPlayer(page: Page, label: string, slug: string) {
  const stamp = Date.now();
  const who = { email: `e2e-${slug}-${stamp}@fnt.kz`, password: 'E2e-Self-2026', name: `[e2e] ${label} ${stamp}` };
  return { ...who, id: (await signupPlayer(page.request, who)).id };
}

const userIdOf = async (request: APIRequestContext, tid: string, email: string, role = 'player') => {
  const found = (await (await request.get(`/api/tournaments/${tid}/candidates/?role=${role}&q=${encodeURIComponent(email)}`)).json()) as { id: string }[];
  expect(found, email).toHaveLength(1);
  return found[0].id;
};

test('заявка спортсмена: отказ допуска, подача, отзыв', async ({ page, request }) => {
  test.setTimeout(90_000);
  await adminApi(request);
  const name = `[e2e] Открытый ${Date.now()}`;
  const created = await request.post('/api/tournaments/', {
    data: { name, starts_at: new Date(2026, 11, 20, 10).toISOString(), format: 'single_elimination', template: 'open' },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  try {
    // Турнир для женщин: учётка проверок условие не проходит.
    expect((await request.patch(`/api/tournaments/${id}/update/`, { data: { sex: 'f' } })).status()).toBe(200);
    expect((await request.patch(`/api/tournaments/${id}/player-recruitment/`, { data: { open: true, until: '2026-12-15' } })).status()).toBe(200);
    expect((await request.post(`/api/tournaments/${id}/publish/`, { data: {} })).status()).toBe(201);

    await signIn(page, E2E_PLAYER);
    await page.waitForURL((u) => u.pathname === '/player/home');
    await page.goto(`/player/tournaments/${id}`);
    // Разделы — меню строками, каждый своей страницей.
    await expect(page.getByTestId('account-link')).toHaveText(['Информация', 'Расписание', 'Результаты', 'Сетка', 'Участники']);
    await page.getByRole('link', { name: 'Информация' }).click();
    await page.waitForURL((u) => u.pathname === `/player/tournaments/${id}/info`);
    await expect(page.getByTestId('player-fact').filter({ hasText: 'Матч' })).toContainText('побед');
    await page.getByTestId('page-back').click();
    const bar = page.getByTestId('self-application');
    await expect(bar).toHaveAttribute('data-state', 'open');
    await expect(bar.getByTestId('self-recruitment')).toHaveText('Приём до 15.12.2026');
    await bar.getByTestId('self-apply').click();
    await expect(page.getByText('Турнир для: женщины.')).toBeVisible(); // отказ — тостом
    await expect(bar).toHaveAttribute('data-state', 'open');
    await page.screenshot({ path: 'test-results/athlete/apply-refused.png' });

    // Условия поправили и опубликовали — заявка проходит.
    expect((await request.patch(`/api/tournaments/${id}/update/`, { data: { sex: '' } })).status()).toBe(200);
    expect((await request.post(`/api/tournaments/${id}/publish/`, { data: {} })).status()).toBe(201);
    await page.reload();
    await page.getByTestId('self-apply').click();
    await expect(bar).toHaveAttribute('data-state', 'entered');
    // Значка «Заявка подана» нет ✳ (30.11.2026) — тост.
    await expect(page.getByText('Заявка подана')).toBeVisible();
    await expect(bar.getByTestId('self-entry-state')).toHaveCount(0);
    await expect(bar.getByTestId('self-apply')).toHaveCount(0);
    const roster = (await (await request.get(`/api/tournaments/${id}/participants/`)).json()) as { user: { email: string }; entered_as: string }[];
    expect(roster.map((p) => [p.user.email, p.entered_as])).toEqual([[E2E_PLAYER.email, 'self']]);
    await page.screenshot({ path: 'test-results/athlete/apply-entered.png' });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(bar.getByTestId('self-withdraw')).toBeVisible();
    await page.screenshot({ path: 'test-results/athlete/apply-entered-phone.png' });

    // Отзыв — с подтверждением; спортсмен уходит из состава.
    await bar.getByTestId('self-withdraw').click();
    await page.getByTestId('self-withdraw-ok').click();
    await expect(bar).toHaveAttribute('data-state', 'open');
    await expect(bar.getByTestId('self-apply')).toBeVisible();
    expect(((await (await request.get(`/api/tournaments/${id}/participants/`)).json()) as unknown[]).length).toBe(0);
  } finally {
    await request.delete(`/api/tournaments/${id}/`);
  }
});

test('«Мой матч»: следующий по расписанию, затем идёт со счётом по партиям', async ({ page, request, playwright, baseURL }) => {
  test.setTimeout(90_000);
  await adminApi(request);
  const created = await request.post('/api/tournaments/', {
    data: { name: `[e2e] Мой матч ${Date.now()}`, starts_at: new Date(2026, 10, 30, 10).toISOString(), format: 'groups', group_size: 4, games_to_win: 3 },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const referee = await playwright.request.newContext({ baseURL });
  try {
    const me = await userIdOf(request, id, E2E_PLAYER.email);
    const seeded = ((await (await request.get(`/api/tournaments/${id}/candidates/?role=player`)).json()) as { id: string; email: string | null }[])
      .filter((c) => !(c.email ?? '').startsWith('e2e-'))[0];
    for (const uid of [me, seeded.id]) expect((await request.post(`/api/tournaments/${id}/participants/`, { data: { user_id: uid } })).status()).toBe(201);
    for (const [email, position] of [[E2E_ADMIN.email, 'chief_referee'], [E2E_REFEREE.email, 'referee']]) {
      const uid = await userIdOf(request, id, email, 'referee');
      const r = await request.post(`/api/tournaments/${id}/referees/`, { data: { user_id: uid, position } });
      expect(r.status(), await r.text()).toBe(201);
    }
    const built = await request.post(`/api/tournaments/${id}/schedule/build/`, {
      data: { tables: 1, match_minutes: 30, days: [{ date: '2026-11-30', start: '10:00', end: '18:00' }] },
    });
    expect(built.status(), await built.text()).toBe(200);
    // На согласование — и утверждает ГСК ✳ (01.12.2026): у E2E-администратора права председателя.
    expect((await request.post(`/api/tournaments/${id}/schedule/submit/`)).status()).toBe(200);
    expect((await request.post(`/api/tournaments/${id}/schedule/finalize/`)).status()).toBe(200);
    const sched = (await (await request.get(`/api/tournaments/${id}/schedule/`)).json()) as {
      matches: { id: number; player1: { id: string; name: string }; player2: { id: string; name: string } }[];
    };
    const match = sched.matches[0];
    const opponent = match.player1.id === me ? match.player2 : match.player1;
    const iAmFirst = match.player1.id === me;

    await signIn(page, E2E_PLAYER);
    await page.waitForURL((u) => u.pathname === '/player/home');
    // Раздела «Мой матч» в меню нет ✳ (30.11.2026) — страница по адресу.
    await page.goto('/player/match');
    const next = page.locator('[data-testid="my-match"][data-kind="next"]');
    await expect(next).toHaveAttribute('data-match', String(match.id));
    await expect(next.getByTestId('my-match-table')).toHaveText('Стол 1');
    await expect(next.getByTestId('my-match-time')).toHaveText('30.11, 10:00');
    await expect(next.getByTestId('my-match-them')).toContainText(opponent.name.split(' ')[0]);
    await expect(next.getByTestId('my-match-score-me')).toHaveText('–');
    await expect(page.locator('[data-testid="my-match"][data-kind="current"]')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/athlete/match-next.png' });

    // Судья стола начинает матч и записывает партию 11 : 7 в пользу спортсмена.
    expect((await referee.post('/api/auth/login/email/', { data: E2E_REFEREE })).status()).toBe(200);
    const act = (body: Record<string, unknown>) => referee.post(`/api/tournaments/${id}/group-matches/${match.id}/scoring/`, { data: body });
    expect((await act({ action: 'start' })).status()).toBe(200);
    const g = await act({ action: 'game', a: iAmFirst ? 11 : 7, b: iAmFirst ? 7 : 11 });
    expect(g.status(), await g.text()).toBe(200);

    // Опрос раз в 15 с — партия появляется сама, без перезагрузки.
    const live = page.locator('[data-testid="my-match"][data-kind="current"]');
    await expect(live).toBeVisible({ timeout: 25_000 });
    await expect(live.getByTestId('my-match-score-me')).toHaveText('1');
    await expect(live.getByTestId('my-match-score-them')).toHaveText('0');
    await expect(live.getByTestId('my-match-me').getByTestId('my-match-game')).toHaveText(['11']);
    await expect(live.getByTestId('my-match-them').getByTestId('my-match-game')).toHaveText(['7']);
    await expect(live.getByTestId('my-match-h2h')).toHaveText('0 : 0');
    await page.screenshot({ path: 'test-results/athlete/match-live.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(live.getByTestId('my-match-score-me')).toBeVisible();
    await page.screenshot({ path: 'test-results/athlete/match-live-phone.png' });
  } finally {
    await referee.dispose();
    await request.delete(`/api/tournaments/${id}/`);
  }
});

test('«Аналитика»: показатели, сила соперника и история турниров сходятся', async ({ page, request }) => {
  test.setTimeout(90_000);
  await adminApi(request);
  const stamp = Date.now();
  const athlete = async (name: string, legacy: number) => {
    const r = await request.post('/api/rating/athletes/', { data: { name: `[e2e] ${name} ${stamp}`, origin: 'legacy', legacy } });
    expect(r.status(), await r.text()).toBe(201);
    return ((await r.json()) as { user_id: string }).user_id;
  };
  const strong = await athlete('Сильный', 40);
  const equal = await athlete('Равный', 2);
  const me = await registerPlayer(page, 'Аналитика', 'analytics');
  const title = `[e2e] Аналитика ${stamp}`;
  const created = await request.post('/api/tournaments/', {
    data: { name: title, starts_at: new Date(2026, 10, 28, 10).toISOString(), format: 'groups', group_size: 4 },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  let finished = false;
  try {
    await confirmPlayer(me.id);
    for (const uid of [me.id, strong, equal]) expect((await request.post(`/api/tournaments/${id}/participants/`, { data: { user_id: uid } })).status()).toBe(201);
    expect((await request.post(`/api/tournaments/${id}/schedule/manual/`, { data: { on: true } })).status()).toBe(200);
    for (const [a, b, sa, sb] of [[me.id, strong, 3, 2], [me.id, equal, 1, 3]] as const) {
      const r = await request.post(`/api/tournaments/${id}/schedule/manual/matches/`, { data: { a, b, score_a: sa, score_b: sb } });
      expect(r.status(), await r.text()).toBe(200);
    }
    const fin = await request.post(`/api/tournaments/${id}/schedule/manual/finish/`);
    expect(fin.status(), await fin.text()).toBe(200);
    finished = true;

    await page.goto('/player/analytics');
    const kpis = page.getByTestId('analytics-kpis');
    await expect(kpis.getByTestId('analytics-matches')).toContainText('2');
    await expect(kpis.getByTestId('analytics-wl')).toHaveText('1 : 1');
    await expect(kpis.getByTestId('analytics-share')).toContainText('50%');
    await expect(page.getByTestId('analytics-form').locator('[data-result]')).toHaveCount(2);
    await expect(page.getByTestId('analytics-streak')).toHaveText('Серия: 1 поражение');
    const band = (key: string) => page.locator(`[data-testid="analytics-band"][data-band="${key}"]`);
    await expect(band('much_stronger')).toContainText('1 : 0');
    await expect(band('equal')).toContainText('0 : 1');
    await expect(page.getByTestId('analytics-band')).toHaveCount(2);
    const row = page.getByTestId('analytics-tournament');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(title);
    await expect(row.getByTestId('analytics-tournament-wl')).toHaveText('1 : 1');
    await expect(page.getByTestId('analytics-seasons').getByTestId('analytics-season-2026')).toBeVisible();
    await expect(page.getByTestId('analytics-months').locator('canvas')).toBeVisible();
    await page.screenshot({ path: 'test-results/athlete/analytics.png', fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(kpis).toBeVisible();
    await page.screenshot({ path: 'test-results/athlete/analytics-phone.png' });
    await page.getByTestId('analytics-bands').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/athlete/analytics-phone-bands.png' });

    // Строка турнира — страница турнира в кабинете спортсмена.
    await row.click();
    await page.waitForURL((u) => u.pathname === `/player/tournaments/${id}`);
  } finally {
    if (finished) await request.post(`/api/tournaments/${id}/schedule/manual/unfinish/`);
    await request.delete(`/api/tournaments/${id}/`);
  }
});

test('«Изменение данных»: контакты и фото, отказ по полю, запись в журнале', async ({ page, request }) => {
  test.setTimeout(90_000);
  const me = await registerPlayer(page, 'Данные', 'data');
  const taken = `e2e-taken-${Date.now()}@fnt.kz`;
  await signupPlayer(request, { name: `[e2e] Занятая почта ${Date.now()}`, email: taken, password: 'E2e-Self-2026' });

  // Только что зарегистрированный — без рейтинговой карточки: шапка с именем и «Изменить данные» всё равно есть.
  await page.goto('/player');
  await expect(page.getByTestId('player-no-card')).toBeVisible();
  await expect(page.getByTestId('member-name')).toContainText(me.name.split(' ')[0]);
  await page.screenshot({ path: 'test-results/athlete/profile-no-card.png' });
  await page.getByTestId('profile-edit-data').click();
  await page.waitForURL((u) => u.pathname === '/player/data');
  await expect(page.getByTestId('my-data-name')).toHaveText(me.name);
  await expect(page.getByTestId('contacts-email')).toHaveValue(me.email);
  await expect(page.getByTestId('contacts-save')).toBeDisabled();

  // Чужая почта — отказ под полем, ничего не сохранено.
  await page.getByTestId('contacts-email').fill(taken);
  await page.getByTestId('contacts-phone').fill('+7 701 555 44 33');
  await page.getByTestId('contacts-save').click();
  await expect(page.getByTestId('contacts-email-error')).toHaveText('Эта почта уже у другой учётной записи.');
  await page.screenshot({ path: 'test-results/athlete/data-refused.png' });

  const fresh = `e2e-fresh-${Date.now()}@fnt.kz`;
  await page.getByTestId('contacts-email').fill(fresh);
  await page.getByTestId('contacts-save').click();
  await expect(page.getByTestId('contacts-saved')).toBeVisible();
  await expect(page.getByTestId('contacts-phone')).toHaveValue('+77015554433');
  await page.reload();
  await expect(page.getByTestId('contacts-email')).toHaveValue(fresh);
  await expect(page.getByTestId('contacts-phone')).toHaveValue('+77015554433');

  // Фото: файл → обрезка → «Сохранить»; на экране — загруженный снимок.
  await expect(page.getByTestId('my-data-avatar')).toHaveAttribute('data-photo', 'no');
  await page.getByTestId('image-open-avatar').click();
  // Голубой квадрат бренда 32 × 32.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAK0lEQVR42mPg2nydpohh1IJRC0YtGLVg1IJRC0YtGLVg1IJRC0YtGCoWAAAWHFBb6iANYgAAAABJRU5ErkJggg==', 'base64');
  await page.getByTestId('image-input-avatar').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByTestId('image-crop')).toBeVisible();
  await page.getByTestId('image-dialog-avatar').getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByTestId('my-data-avatar')).toHaveAttribute('data-photo', 'yes');
  await page.screenshot({ path: 'test-results/athlete/data-saved.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/athlete/data-phone.png', fullPage: true });

  // Журнал действий «по человеку»: контакты и фото.
  await adminApi(request);
  const log = (await (await request.get(`/api/audit/?person=${me.id}`)).json()) as { results: { action: string; details: { label: string; after: string | null }[] }[] };
  const contacts = log.results.find((e) => e.action === 'contacts_changed')!;
  expect(contacts.details).toEqual(expect.arrayContaining([expect.objectContaining({ label: 'Почта', after: fresh }), expect.objectContaining({ label: 'Телефон', after: '+77015554433' })]));
  expect(log.results.some((e) => e.action === 'avatar_changed')).toBe(true);
});
