import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_GSK, E2E_REFEREE } from './global-setup';

/* Лига у председателя ГСК, протокол тура и итоги сезона ✳ (30.11.2026, LEAGUE.md «Лига у председателя
   ГСК», «Протокол тура», «Итоги сезона»).

   1. Председатель: сезон стоит в его «Календаре» и открывается под `/gsk/league/…`; на туре он назначает
      главного судью и вносит неявку; «Итоги» — предпросмотр с несыгранными встречами, после всех встреч —
      «Закрыть сезон»: переходы записаны (вверх — первые двое второй лиги, вниз — последние двое Суперлиги).
   2. Главный судья: тур в его кабинете («Лига» → «Главный судья»), встречи сыграны — «Закрыть протокол»,
      дальше «Протокол закрыт» и срок правки.

   Сезоны, лиги и команды заводятся по API; всё «[e2e] » сносит засев. */

const OUT = 'test-results/league-closing';

type Api = APIRequestContext;

async function login(request: Api, who: { email: string; password: string }) {
  const r = await request.post('/api/auth/login/email/', { data: { email: who.email, password: who.password } });
  expect(r.status()).toBe(200);
}

async function json<T>(res: Awaited<ReturnType<Api['post']>>, status = 201): Promise<T> {
  expect(res.status(), await res.text()).toBe(status);
  return (await res.json()) as T;
}

/** Сезон: две мужские лиги по четыре команды и по туру в каждой. Уровни — свои у прогона. */
async function seasonWithTwoLeagues(request: Api, stamp: number) {
  const season = await json<{ id: string; name: string }>(await request.post('/api/league/seasons/', { data: { year: 2026, name: `[e2e] Итоги ${stamp}` } }));
  const club = await json<{ id: string }>(await request.post('/api/clubs/', { data: { name: `[e2e] Клуб итогов ${stamp}` } }));
  const level = 100 + (stamp % 700) * 2;
  const leagues = [];
  for (const [name, lvl, prefix] of [[`[e2e] Высшая ${stamp}`, level, 'S'], [`[e2e] Вторая ${stamp}`, level + 1, 'U']] as const) {
    const d = await json<{ id: string }>(await request.post('/api/league/divisions/', { data: { season_id: season.id, gender: 'm', name, level: lvl } }));
    for (let i = 1; i <= 4; i++) await json(await request.post(`/api/league/divisions/${d.id}/teams/`, { data: { club_id: club.id, name: `${prefix}${i} ${stamp}` } }));
    const tour = await json<{ id: string }>(await request.post(`/api/league/divisions/${d.id}/tours/`, { data: { number: 1, city: 'Астана', starts_on: '2026-12-05' } }));
    leagues.push({ id: d.id, name, tour: tour.id });
  }
  return { season, leagues };
}

/** Все несыгранные встречи тура — неявкой «b»: в паре «a» заявлена раньше, места — по заявке. */
async function playAll(request: Api, tourId: string) {
  const tour = (await (await request.get(`/api/league/tours/${tourId}/`)).json()) as { matches: { id: number; status: string }[] };
  for (const m of tour.matches.filter((x) => x.status !== 'finished')) {
    await json(await request.post(`/api/league/team-matches/${m.id}/no-show/`, { data: { absent: 'b' } }), 200);
  }
}

async function signIn(page: Page, who: { email: string; password: string }, home: string) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home);
}

test('председатель ГСК: Лига в календаре, главный судья тура, итоги и «Закрыть сезон»', async ({ page, request }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  await login(request, E2E_ADMIN);
  const { season, leagues } = await seasonWithTwoLeagues(request, stamp);
  const [top, second] = leagues;

  await signIn(page, E2E_GSK, '/gsk');

  // Сезон — строкой «Таблицы» календаря председателя; строка ведёт в его кабинет, а не к администратору.
  await page.goto('/gsk/calendar?view=table');
  await page.getByText(`Евразийская лига · ${season.name}`).first().click();
  await page.waitForURL(`/gsk/league/seasons/${season.id}/leagues`);
  await expect(page.getByTestId('page-title')).toHaveCount(0); // заголовка над вкладками нет ✳ 07.12.2026
  await page.screenshot({ path: `${OUT}/gsk-season.png` });

  // Тур высшей лиги, «Судьи»: главный судья — из судей, не игроков сезона.
  await page.goto(`/gsk/league/tours/${top.tour}/referees`);
  await page.getByTestId('tour-chief').click();
  const pick = page.getByTestId('tour-chief-pick');
  await pick.getByTestId('tour-chief-search').fill('Судья (проверки)');
  await pick.locator('[data-testid="tour-chief-candidate"][data-name="Судья (проверки)"]').click();
  await expect(page.getByTestId('tour-chief')).toHaveAttribute('data-name', 'Судья (проверки)');
  await page.screenshot({ path: `${OUT}/gsk-tour-referees.png` });

  // «Встречи»: председатель вносит неявку в первую встречу; протокол — «Идёт», главный судья в полосе.
  await page.getByRole('button', { name: 'Встречи', exact: true }).click();
  await page.waitForURL(/\/matches$/);
  await expect(page.getByTestId('tour-protocol-chief')).toHaveText('Судья (проверки)');
  await expect(page.getByTestId('tour-protocol-state')).toHaveAttribute('data-state', 'playing');
  await page.locator(`[data-testid="match-row"][data-match="S1 ${stamp} — S2 ${stamp}"]`).click();
  await page.getByTestId('match-dialog').getByTestId('no-show-b').click();
  await expect(page.locator(`[data-testid="match-row"][data-match="S1 ${stamp} — S2 ${stamp}"]`)).toContainText('3 : 0 (неявка)');
  await page.screenshot({ path: `${OUT}/gsk-tour-matches.png` });

  // «Итоги» до конца сезона: предпросмотр и число несыгранных; закрыть сервер не даёт.
  await page.goto(`/gsk/league/seasons/${season.id}/results`);
  await expect(page.getByTestId('season-results-state')).toHaveAttribute('data-recorded', 'false');
  await expect(page.getByTestId('season-results-pending')).toHaveText('Не сыграно встреч: 11');
  await page.getByTestId('season-close').click();
  await page.getByTestId('season-close-ok').click();
  await expect(page.getByTestId('season-results-error')).toHaveText('Не сыграно встреч: 11 — внесите счёт или неявку.');

  // Все встречи сыграны — «Закрыть сезон» записывает переходы.
  await playAll(request, top.tour);
  await playAll(request, second.tour);
  await page.reload();
  await expect(page.getByTestId('season-results-pending')).toHaveCount(0);
  await page.getByTestId('season-close').click();
  await expect(page.getByTestId('season-close-confirm')).toContainText('Вверх: 2, вниз: 2');
  await page.getByTestId('season-close-ok').click();
  await expect(page.getByTestId('season-results-state')).toHaveAttribute('data-recorded', 'true');
  const row = (team: string) => page.locator(`[data-testid="season-result-row"][data-team="${team} ${stamp}"]`);
  await expect(row('U1').getByTestId('result-movement')).toHaveText(top.name);
  await expect(row('U2')).toHaveAttribute('data-movement', 'up');
  await expect(row('S3').getByTestId('result-movement')).toHaveText(second.name);
  await expect(row('S4')).toHaveAttribute('data-movement', 'down');
  await expect(row('S1')).toHaveAttribute('data-movement', 'stay');
  await expect(page.getByTestId('season-reopen')).toBeVisible();
  await page.screenshot({ path: `${OUT}/gsk-season-results.png`, fullPage: true });

  // Тот же экран на телефоне.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(row('U1')).toHaveAttribute('data-movement', 'up');
  await page.screenshot({ path: `${OUT}/gsk-season-results-phone.png` });
});

test('главный судья тура: тур в кабинете судьи, «Закрыть протокол»', async ({ page, request }) => {
  test.setTimeout(90_000);
  const stamp = Date.now() + 1;
  await login(request, E2E_ADMIN);
  const { leagues } = await seasonWithTwoLeagues(request, stamp);
  const [top] = leagues;
  const referees = (await (await request.get(`/api/league/tours/${top.tour}/chief/candidates/?q=${encodeURIComponent('Судья (проверки)')}`)).json()) as { id: string; name: string }[];
  const chief = referees.find((r) => r.name === 'Судья (проверки)')!;
  await json(await request.post(`/api/league/tours/${top.tour}/chief/`, { data: { user_id: chief.id } }), 200);
  await playAll(request, top.tour);

  await signIn(page, E2E_REFEREE, '/referee');
  await page.goto('/referee/league');
  const tourRow = page.locator(`[data-testid="referee-chief-tour"][data-tour="${top.tour}"]`);
  await expect(tourRow.getByTestId('referee-chief-tour-state')).toHaveAttribute('data-state', 'played');
  await page.screenshot({ path: `${OUT}/referee-league.png` });
  await tourRow.click();
  await page.waitForURL(`/referee/league/tours/${top.tour}`);
  await expect(page.getByTestId('match-row')).toHaveCount(6);
  await expect(page.getByTestId('tour-protocol-state')).toHaveAttribute('data-state', 'played');
  await page.getByTestId('tour-protocol-close').click();
  await page.getByTestId('tour-protocol-close-ok').click();
  await expect(page.getByTestId('tour-protocol-state')).toHaveAttribute('data-state', 'closed');
  await expect(page.getByTestId('tour-protocol-until')).toContainText('Правка до');
  await expect(page.getByTestId('tour-protocol-close')).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/referee-tour-closed.png` });

  // Тот же экран на телефоне.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByTestId('tour-protocol-state')).toHaveAttribute('data-state', 'closed');
  await page.screenshot({ path: `${OUT}/referee-tour-closed-phone.png` });
});
