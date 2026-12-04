import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_NATIONAL_COACH, E2E_TEAM_COACH } from './global-setup';

/* Разделы сайта «Соревнования», «Календарь», «Результаты», «Сборные», рейтинг в рамке сайта и «Календарь сайта»
   администратора ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»).

   Опора — `seed_site_demo`: завершённый турнир «[e2e] Сайт: Кубок с сеткой» (полуфиналы и финал из четырёх лидеров
   листа, категория «Кубок РК», начался три дня назад), его альбом и видео, международное событие «[e2e] Сайт: WTT
   Feeder Doha» через 10–13 дней. Всё «[e2e] » сносится засевом. */

const CUP = '[e2e] Сайт: Кубок с сеткой';
const EVENT = '[e2e] Сайт: WTT Feeder Doha';

const dayFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Набрать дату в `DateInput` по сегментам (день, месяц, год). Страница должна успеть ожить — иначе первые
 *  нажатия уходят в разметку до гидратации, поэтому ждём сеть и печатаем с паузой. */
async function typeDate(page: Page, testId: string, iso: string) {
  const [y, m, d] = iso.split('-');
  await page.waitForLoadState('networkidle');
  await page.getByTestId(testId).locator('[data-type="day"]').click();
  await page.keyboard.type(d + m + y, { delay: 80 });
}

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

async function apiAs(request: APIRequestContext, account: { email: string; password: string }) {
  expect((await request.post('/api/auth/login/email/', { data: { email: account.email, password: account.password } })).status()).toBe(200);
}

const rows = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`);
const titles = (page: Page, testId: string) => rows(page, testId).getByTestId('calendar-title');

// Первая сборка страниц у webpack в копии репозитория долгая — запас по времени.
test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  execFileSync(process.execPath, [tsx, '--conditions=react-server', '--env-file-if-exists=.env.local', 'scripts/manage.ts', 'seed_site_demo'], { cwd: process.cwd(), stdio: 'inherit' });
});

test('«Соревнования»: состояние, категория, возраст, поиск и даты считает сервер по адресу', async ({ page }) => {
  await page.goto('/competitions');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);

  await page.locator('[data-testid="filter-status"][data-value="finished"]').click();
  await page.waitForURL((u) => u.searchParams.get('status') === 'finished');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(0);
  await expect(page.locator('[data-testid="competition-row"] [data-testid="calendar-status"]').first()).toHaveAttribute('data-status', 'finished');

  await page.locator('[data-testid="filter-status"][data-value=""]').click();
  await page.waitForURL((u) => !u.searchParams.has('status'));
  await page.locator('[data-testid="filter-category"][data-value="international"]').click();
  await page.waitForURL((u) => u.searchParams.get('category') === 'international' && !u.searchParams.has('status'));
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  for (const c of await page.locator('[data-testid="competition-row"] [data-testid="calendar-category"]').all()) await expect(c).toHaveAttribute('data-category', 'international');

  // Возраст: у кубка предела нет — «взрослые»; у события возраста нет — под возрастной отбор оно не идёт.
  await page.goto('/competitions?age=u15');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  await page.goto('/competitions?age=adult');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(0);

  await page.goto('/competitions');
  await page.getByTestId('competitions-search').fill('кубок с сеткой');
  await page.getByTestId('competitions-search').press('Enter');
  await page.waitForURL((u) => u.searchParams.get('q') === 'кубок с сеткой');
  await expect(titles(page, 'competition-row')).toHaveText([CUP]);

  // Период: с завтрашнего дня — кубок (три дня назад) уходит, событие остаётся.
  await page.goto('/competitions?category=international');
  await typeDate(page, 'filter-from', dayFromNow(1));
  await page.waitForURL((u) => u.searchParams.get('from') === dayFromNow(1));
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);
  await page.goto(`/competitions?from=${dayFromNow(1)}`);
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/site-competitions.png', fullPage: true });
});

test('«Календарь»: месяц листается в адресе, отбор по категории, файл .ics', async ({ page, request }) => {
  const eventDay = dayFromNow(10);
  const month = eventDay.slice(0, 7);
  await page.goto(`/calendar?month=${month}`);
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', month);
  const cell = page.locator(`[data-testid="calendar-day"][data-day="${eventDay}"]`);
  await expect(cell.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(1);
  // Событие идёт четыре дня — оно в клетке последнего дня и нет его днём позже.
  await expect(page.locator(`[data-testid="calendar-day"][data-day="${dayFromNow(13)}"]`).getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(1);
  await expect(page.locator(`[data-testid="calendar-day"][data-day="${dayFromNow(14)}"]`).getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(0);

  await page.getByTestId('calendar-next').click();
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  await page.waitForURL((u) => u.searchParams.get('month') === next.toISOString().slice(0, 7));
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', next.toISOString().slice(0, 7));
  await page.getByTestId('calendar-prev').click();
  await page.waitForURL((u) => u.searchParams.get('month') === month);
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', month);

  await page.locator('[data-testid="filter-category"][data-value="cup"]').click();
  await page.waitForURL((u) => u.searchParams.get('category') === 'cup' && u.searchParams.get('month') === month);
  await expect(page.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(0);
  await expect(page.getByTestId('calendar-nearest').getByText(EVENT)).toHaveCount(0);
  await expect(page.locator('[data-testid="filter-category"][aria-current="true"]')).toHaveAttribute('data-value', 'cup');
  await page.locator('[data-testid="filter-category"][data-value="international"]').click();
  await page.waitForURL((u) => u.searchParams.get('category') === 'international');
  await expect(page.getByTestId('calendar-nearest').getByTestId('nearest-item').filter({ hasText: EVENT })).toHaveCount(1);

  // Ссылка .ics несёт тот же отбор; файл — iCalendar с событием на весь день и исключительным концом.
  await expect(page.getByTestId('calendar-ics')).toHaveAttribute('href', '/calendar.ics?category=international');
  const res = await request.get('/calendar.ics?category=international');
  expect(res.headers()['content-type']).toBe('text/calendar; charset=utf-8');
  const text = await res.text();
  expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  expect(text).toContain(`SUMMARY:${EVENT}\r\n`);
  expect(text).toContain(`DTSTART;VALUE=DATE:${eventDay.replace(/-/g, '')}\r\n`);
  expect(text).toContain(`DTEND;VALUE=DATE:${dayFromNow(14).replace(/-/g, '')}\r\n`);
  expect(text).not.toContain(CUP);
  await page.screenshot({ path: 'test-results/site-calendar.png', fullPage: true });
});

test('«Результаты» → страница соревнования: места, сетка, трансляция, фото, .ics', async ({ page, request }) => {
  await page.goto('/results');
  await page.getByTestId('results-search').fill('Кубок с сеткой');
  await page.getByTestId('results-search').press('Enter');
  await page.waitForURL((u) => u.searchParams.get('q') === 'Кубок с сеткой');
  await expect(titles(page, 'result-row')).toHaveText([CUP]);
  await rows(page, 'result-row').click();
  await page.waitForURL(/\/competitions\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  await expect(page.getByTestId('site-page-title')).toHaveText(CUP);

  // Места: победитель финала — 1, финалист — 2, проигравшие полуфиналов делят 3-е.
  const places = page.getByTestId('competition-placing');
  await expect(places).toHaveCount(4);
  expect(await places.evaluateAll((els) => els.map((e) => e.getAttribute('data-place')))).toEqual(['1', '2', '3', '3']);
  // Сетка: два полуфинала и финал; победитель финала — тот же, что на первом месте.
  // Сетка сайта ✳ 04.12.2026 (`SiteBracket`): этапы полосой, оба круга помещаются на широком экране.
  const bracket = page.getByTestId('competition-bracket');
  await expect(bracket.getByTestId('bracket-stage')).toHaveText(['1/2', 'Финал']);
  await expect(bracket.getByTestId('bracket-match')).toHaveCount(3);
  const champion = (await places.first().getByRole('link').textContent())!.split(' ')[0];
  await expect(bracket.locator('[data-match="1-0"] [data-testid="bracket-row"][data-won="true"]')).toContainText(champion);

  await expect(page.getByTestId('competition-album')).toHaveAttribute('href', '/gallery/e2e-site-album');
  const video = page.getByTestId('competition-video');
  await expect(video).toHaveAttribute('data-youtube', 'dQw4w9WgXcQ');
  await expect(page.getByTestId('competition-video-player')).toHaveCount(0);
  await video.getByTestId('competition-video-play').click();
  await expect(page.getByTestId('competition-video-player')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);

  await expect(page.getByTestId('competition-ics')).toHaveAttribute('href', `/competitions/${id}/calendar.ics`);
  const ics = await (await request.get(`/competitions/${id}/calendar.ics`)).text();
  expect(ics).toContain(`UID:t-${id}@ttfrk.kz\r\n`);
  expect(ics).toContain(`DTSTART;VALUE=DATE:${dayFromNow(-3).replace(/-/g, '')}\r\n`);
  expect(ics).toContain(`DTEND;VALUE=DATE:${dayFromNow(-1).replace(/-/g, '')}\r\n`);
  await page.screenshot({ path: 'test-results/site-competition-results.png', fullPage: true });
});

test('«Сборные»: карточки по возрастным группам, тренер — в своей группе', async ({ page, request }) => {
  const stamp = Date.now();
  const athlete = `[e2e] Кадет Сайта ${stamp}`;
  await apiAs(request, E2E_ADMIN);
  expect((await request.post('/api/rating/athletes/', { data: { name: athlete, sex: 'm', region: 'Павлодарская область', birth_year: 2012 } })).status()).toBe(201);
  await apiAs(request, E2E_NATIONAL_COACH);
  const cands = (await (await request.get('/api/national/members/candidates/?q=' + encodeURIComponent(String(stamp)))).json()) as { id: string; name: string }[];
  const user = cands.find((c) => c.name === athlete)!;
  expect((await request.post('/api/national/members/', { data: { user_id: user.id, age_group: 'cadet' } })).status()).toBe(201);

  await page.goto('/teams');
  await expect(page.getByTestId('team')).toHaveAttribute('data-team', 'adult');
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(0);
  await page.locator('[data-testid="team-tab"][data-team="cadet"]').click();
  await page.waitForURL((u) => u.searchParams.get('team') === 'cadet');
  const card = page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) });
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('team-fact-Регион')).toHaveText('Павлодарская область');
  await expect(card.getByTestId('team-fact-Возраст')).toHaveText(`${new Date().getFullYear() - 2012} лет`);
  await expect(card.getByRole('link')).toHaveAttribute('href', `/rating/${user.id}`);

  // Тренер юниоров — в юниорской сборной, не в кадетской; главный тренер — везде.
  const coaches = page.getByTestId('team-coaches');
  await expect(coaches.getByText('Тренер юношей (проверки)')).toHaveCount(0);
  await expect(coaches.getByText('Главный тренер сборной (проверки)')).toHaveCount(1);
  await page.locator(`[data-testid="team-tab"][data-team="${E2E_TEAM_COACH.ageGroup}"]`).click();
  await page.waitForURL((u) => u.searchParams.get('team') === 'junior');
  await expect(page.getByTestId('team-coaches').getByText('Тренер юношей (проверки)')).toHaveCount(1);
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(0);
});

test('администратор заводит событие календаря и ставит категорию турнира — оба видны на сайте', async ({ page }) => {
  const title = `[e2e] Сайт: сбор ${Date.now()}`;
  await signIn(page, E2E_ADMIN);
  await page.waitForURL((u) => u.pathname === '/dashboard');
  await page.goto('/dashboard/site/calendar');
  await page.getByTestId('site-event-create').click();
  const dialog = page.getByTestId('site-event-dialog');
  await dialog.getByTestId('site-event-field-title').fill(title);
  await typeDate(page, 'site-event-field-start', dayFromNow(20));
  await typeDate(page, 'site-event-field-end', dayFromNow(25));
  await dialog.getByTestId('site-event-field-place').fill('Шэньчжэнь');
  await dialog.getByTestId('site-event-field-region').fill('Китай');
  await page.getByTestId('site-event-field-category').click();
  await page.getByRole('option', { name: 'УТС', exact: true }).click();
  await dialog.getByTestId('site-event-publish').click();
  await expect(dialog).toHaveCount(0);
  const row = page.locator('[data-testid="site-event-row"]').filter({ hasText: title });
  await expect(row).toHaveAttribute('data-published', 'true');

  await page.goto('/competitions?category=camp');
  await expect(titles(page, 'competition-row').filter({ hasText: title })).toHaveCount(1);
  await page.goto(`/calendar?month=${dayFromNow(20).slice(0, 7)}&region=${encodeURIComponent('Китай')}`);
  await expect(page.locator(`[data-testid="calendar-day"][data-day="${dayFromNow(20)}"]`).getByTestId('calendar-event').filter({ hasText: title })).toHaveCount(1);

  // Категория турнира платформы: «Кубок РК» → «TOP-12».
  await page.goto('/dashboard/site/calendar?view=tournaments');
  const cupRow = page.locator('[data-testid="tournament-category-row"]').filter({ hasText: CUP });
  await expect(cupRow).toHaveAttribute('data-category', 'cup');
  await cupRow.getByTestId('tournament-category-picker').click();
  await page.getByRole('option', { name: 'TOP-12', exact: true }).click();
  await expect(cupRow).toHaveAttribute('data-category', 'top12');
  await page.goto('/competitions?category=top12');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await page.goto('/competitions?category=cup');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);

  // Журнал — обе правки.
  await page.goto('/dashboard/log');
  await expect(page.locator('[data-testid="log-row"][data-action="site_event_published"]').first()).toContainText(title);
  await expect(page.locator('[data-testid="log-row"][data-action="site_tournament_category_set"]').first()).toContainText(CUP);
});

test('гость видит рейтинг в рамке сайта: шапка и подвал сайта, без шапки кита', async ({ page }) => {
  await page.goto('/rating');
  await expect(page.getByTestId('site-header')).toBeVisible();
  await expect(page.getByTestId('rating-site-body')).toBeVisible();
  await expect(page.getByTestId('login-link')).toHaveCount(0);
  await expect(page.locator('[data-testid="site-nav-item"][aria-current="page"]')).toHaveText('Рейтинг');
  await page.locator('[data-testid="rating-row"]').first().click();
  await page.waitForURL(/\/rating\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('site-header')).toBeVisible();
  await expect(page.locator('footer')).toBeVisible();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('разделы сайта не шире экрана; календарь на телефоне — списком', async ({ page }) => {
    for (const url of ['/competitions', '/calendar', '/results', '/teams', '/rating']) {
      await page.goto(url);
      await expect(page.getByTestId('site-header')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(390);
    }
    await page.goto(`/calendar?month=${dayFromNow(10).slice(0, 7)}`);
    await expect(page.getByTestId('calendar-grid')).toBeHidden();
    await expect(page.locator('[data-testid="agenda-row"]').filter({ hasText: EVENT })).toBeVisible();
    await page.screenshot({ path: 'test-results/site-calendar-phone.png', fullPage: true });
  });
});
