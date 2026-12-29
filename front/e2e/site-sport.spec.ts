import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_NATIONAL_COACH, E2E_TEAM_COACH } from './global-setup';

/* Разделы сайта «Соревнования», «Календарь», «Результаты», «Сборные» и рейтинг в рамке сайта ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»).

   Опора — `seed_site_demo`: завершённый турнир «[e2e] Сайт: Кубок с сеткой» (полуфиналы и финал из четырёх лидеров
   листа, категория «Кубок РК», начался три дня назад), его альбом и видео, «[e2e] Сайт: Международный
   турнир» через 10–13 дней. Всё «[e2e] » сносится засевом. */

const CUP = '[e2e] Сайт: Кубок с сеткой';
const EVENT = '[e2e] Сайт: Международный турнир';

const dayFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

async function apiAs(request: APIRequestContext, account: { email: string; password: string }) {
  expect((await request.post('/api/auth/login/email/', { data: { email: account.email, password: account.password } })).status()).toBe(200);
}

/** Возрастной состав сборной — отбором «Возраст» на странице команды. */
async function pickAge(page: Page, age: string) {
  await page.getByTestId('team-filter').click();
  await page.locator('[data-testid="team-filter-group"][data-group="team"]').click();
  await page.locator(`[data-testid="team-filter-option"][data-value="${age}"]`).click();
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
  // Отборов на странице нет ✳ (11.12.2026, просьба владельца продукта) — сервер понимает их в адресе.
  await page.goto('/competitions');
  await expect(page.getByTestId('competitions-filters')).toHaveCount(0);
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);

  await page.goto('/competitions?status=finished');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(0);
  await expect(page.locator('[data-testid="competition-row"] [data-testid="calendar-status"]').first()).toHaveAttribute('data-status', 'finished');

  await page.goto('/competitions?category=other');
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  for (const c of await page.locator('[data-testid="competition-row"] [data-testid="calendar-category"]').all()) await expect(c).toHaveAttribute('data-category', 'other');

  // Возраст: предела нет — «взрослые».
  await page.goto('/competitions?age=u15');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  await page.goto('/competitions?age=adult');
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(1);

  await page.goto('/competitions');
  await page.getByTestId('competitions-search').fill('кубок с сеткой');
  await page.getByTestId('competitions-search').press('Enter');
  await page.waitForURL((u) => u.searchParams.get('q') === 'кубок с сеткой');
  await expect(titles(page, 'competition-row')).toHaveText([CUP]);

  // Период: с завтрашнего дня — кубок (три дня назад) уходит, событие остаётся.
  await page.goto(`/competitions?from=${dayFromNow(1)}`);
  await expect(titles(page, 'competition-row').filter({ hasText: CUP })).toHaveCount(0);
  await expect(titles(page, 'competition-row').filter({ hasText: EVENT })).toHaveCount(1);
  await page.screenshot({ path: 'test-results/site-competitions.png', fullPage: true });
});

test('«Календарь»: месяц листается в адресе, отбор по категории, файл .ics', async ({ page, request }) => {
  const eventDay = dayFromNow(10);
  const month = eventDay.slice(0, 7);
  await page.goto(`/calendar?month=${month}`);
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', month);
  await expect(page.getByTestId('calendar-row').filter({ hasText: EVENT })).toHaveCount(1);
  // Событие идёт четыре дня — оно в подсказке последнего дня сетки и нет его днём позже (дни другого месяца пусты).
  const cell = (day: string) => page.locator(`[data-testid="calendar-day"][data-day="${day}"]`);
  await expect(cell(eventDay)).toHaveAttribute('title', new RegExp(EVENT.replace(/[[\]()]/g, '\\$&')));
  if (dayFromNow(13).startsWith(month)) await expect(cell(dayFromNow(13))).toHaveAttribute('title', new RegExp(EVENT.replace(/[[\]()]/g, '\\$&')));
  if (dayFromNow(14).startsWith(month)) expect((await cell(dayFromNow(14)).getAttribute('title')) ?? '').not.toContain(EVENT);

  await page.getByTestId('calendar-next').click();
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  await page.waitForURL((u) => u.searchParams.get('month') === next.toISOString().slice(0, 7));
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', next.toISOString().slice(0, 7));
  await page.getByTestId('calendar-prev').click();
  await page.waitForURL((u) => u.searchParams.get('month') === month);
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', month);

  // «Фильтр» — меню с подменю, как у документов ✳ 27.12.2026: строка показывает выбранное значение.
  const pickCategory = async (value: string) => {
    await page.getByTestId('calendar-filter').click();
    await page.locator('[data-testid="calendar-filter-group"][data-group="category"]').click();
    await page.locator(`[data-testid="calendar-filter-option"][data-group="category"][data-value="${value}"]`).click();
  };
  await pickCategory('main');
  await page.waitForURL((u) => u.searchParams.get('category') === 'main' && u.searchParams.get('month') === month);
  await expect(page.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(0);
  await expect(page.getByTestId('calendar-filter')).toHaveText('Фильтр · 2'); // месяц и категория
  await pickCategory('other');
  await page.waitForURL((u) => u.searchParams.get('category') === 'other');
  await expect(page.getByTestId('calendar-filter')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(1);

  // Команда — в адресе (подменю «Календарь соревнований ›») ✳ 27.12.2026: турнир основной команды в «Пара» не виден.
  await page.goto('/calendar?category=other&division=para');
  await expect(page.locator('[data-testid="division-tab"][aria-current="page"]')).toHaveText('Пара настольный теннис');
  await expect(page.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(0);
  await page.goto('/calendar?category=other&division=main');
  await expect(page.getByTestId('calendar-event').filter({ hasText: EVENT })).toHaveCount(1);

  // Файл .ics отбирает так же (ссылки на странице нет); файл — iCalendar с событием на весь день и исключительным концом.
  const res = await request.get('/calendar.ics?category=other');
  expect(res.headers()['content-type']).toBe('text/calendar; charset=utf-8');
  const text = await res.text();
  expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  expect(text).toContain(`SUMMARY:${EVENT}\r\n`);
  expect(text).toContain(`DTSTART;VALUE=DATE:${eventDay.replace(/-/g, '')}\r\n`);
  expect(text).toContain(`DTEND;VALUE=DATE:${dayFromNow(14).replace(/-/g, '')}\r\n`);
  expect(text).not.toContain(CUP);
  await page.screenshot({ path: 'test-results/site-calendar.png', fullPage: true });
});

test('завершённое соревнование: места, сетка, трансляция, фото, .ics', async ({ page, request }) => {
  await page.goto('/competitions?status=finished&q=' + encodeURIComponent('Кубок с сеткой'));
  await expect(titles(page, 'competition-row')).toHaveText([CUP]);
  await rows(page, 'competition-row').click();
  await page.waitForURL(/\/competitions\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  await expect(page.getByTestId('site-page-title')).toHaveText(CUP);

  // Места: победитель финала — 1, финалист — 2, проигравшие полуфиналов делят 3-е.
  await page.locator('[data-testid="competition-tab"][data-tab="results"]').click();
  const places = page.getByTestId('competition-placing');
  await expect(places).toHaveCount(4);
  expect(await places.evaluateAll((els) => els.map((e) => e.getAttribute('data-place')))).toEqual(['1', '2', '3', '3']);
  const champion = (await places.first().getByRole('link').textContent())!.split(' ')[0];
  // Сетка: два полуфинала и финал; победитель финала — тот же, что на первом месте.
  // Сетка сайта ✳ 04.12.2026 (`SiteBracket`): этапы полосой, оба круга помещаются на широком экране.
  // Разделы страницы — вкладками ✳ 10.12.2026 (образец — расписание NBA в X); завершённый открывается на «Результатах».
  const tab = (id: string) => page.locator(`[data-testid="competition-tab"][data-tab="${id}"]`);
  await expect(tab('results')).toHaveAttribute('aria-selected', 'true');
  await tab('bracket').click();
  const bracket = page.getByTestId('competition-bracket');
  await expect(bracket.getByTestId('bracket-stage')).toHaveText(['SF', 'F']);
  await expect(bracket.getByTestId('bracket-match')).toHaveCount(3);
  await expect(bracket.locator('[data-match="1-0"] [data-testid="bracket-row"][data-won="true"]')).toContainText(champion);

  await tab('photos').click();
  await expect(page.getByTestId('competition-album')).toHaveAttribute('href', '/gallery/e2e-site-album');
  await tab('videos').click();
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
  const added = await request.post('/api/national/members/', { data: { user_id: user.id, age_group: 'cadet' } });
  expect(added.status()).toBe(201);
  const memberId = ((await added.json()) as { id: string }).id;

  await page.goto('/teams');
  await expect(page.getByTestId('team')).toHaveAttribute('data-team', 'adult');
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(0);
  await pickAge(page, 'cadet');
  await page.waitForURL((u) => u.searchParams.get('team') === 'cadet');
  await expect(page.getByTestId('team-age')).toContainText('Кадетская · до 15/13');
  const card = page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) });
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('link')).toHaveAttribute('href', `/rating/${user.id}`);
  // Поиск по имени возраст не сбрасывает ✳ 28.12.2026.
  await page.getByTestId('team-search').fill(String(stamp));
  await page.getByTestId('team-search-submit').click();
  await page.waitForURL((u) => u.searchParams.get('q') === String(stamp) && u.searchParams.get('team') === 'cadet');
  await expect(page.locator('[data-testid="team-athlete"]')).toHaveCount(1);
  await page.goto('/teams?team=cadet&q=нет-такого');
  await expect(page.getByTestId('team-empty')).toHaveText('Ничего не найдено');
  await page.goto('/teams?team=cadet');

  // Тренер юниоров — в юниорской сборной, не в кадетской; главный тренер — везде.
  const coaches = page.getByTestId('team-coaches');
  const coach = (name: string) => page.locator(`[data-testid="team-coach"][data-athlete="${name}"]`);
  await expect(coaches).toBeVisible();
  await expect(coach('Тренер юношей (проверки)')).toHaveCount(0);
  await expect(coach('Главный тренер сборной (проверки)')).toHaveCount(1);
  await pickAge(page, E2E_TEAM_COACH.ageGroup);
  await page.waitForURL((u) => u.searchParams.get('team') === 'junior');
  await expect(coach('Тренер юношей (проверки)')).toHaveCount(1);
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(0);

  // Пара-национальная команда ✳ 24.12.2026 (структура сайта федерации): спортсмен уходит из основной в «Пара».
  expect((await request.patch(`/api/national/members/${memberId}/`, { data: { division: 'para' } })).status()).toBe(200);
  await page.goto('/teams?team=cadet');
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(0);
  // В меню — только команды, возрастов нет ✳ 28.12.2026.
  await page.locator('[data-testid="site-section-menu"][data-section="Спортсмены"]').click();
  await expect(page.getByTestId('site-nested-link')).toHaveText(['Национальная команда', 'Пара-национальная команда', 'Сурдо-национальная команда']);
  await page.locator('[data-testid="site-nested-link"][data-href="/teams/para"]').click();
  await page.waitForURL((u) => u.pathname === '/teams/para');
  await pickAge(page, 'cadet');
  await page.waitForURL((u) => u.pathname === '/teams/para' && u.searchParams.get('team') === 'cadet');
  await expect(page.getByTestId('team')).toHaveAttribute('data-division', 'para');
  await expect(page.locator('[data-testid="team-athlete"]').filter({ hasText: String(stamp) })).toHaveCount(1);
  await expect(page.getByTestId('team-coaches')).toHaveCount(0);
});

test('календарь сайта — опубликованный «Календарь»: отдельного раздела у администратора нет', async ({ page }) => {
  await signIn(page, E2E_ADMIN);
  await page.waitForURL((u) => u.pathname === '/dashboard');
  await expect(page.getByRole('button', { name: 'Документы', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Календарь сайта' })).toHaveCount(0);

  // Черновика на сайте нет; опубликованный из «Календаря» — есть.
  const name = `[e2e] Сайт: публикация ${Date.now()}`;
  const day = dayFromNow(20);
  const made = await page.request.post('/api/tournaments/', { data: { name, starts_at: `${day}T10:00:00+05:00` } });
  expect(made.status(), await made.text()).toBe(201);
  const { id } = (await made.json()) as { id: string };
  await page.goto(`/calendar?month=${day.slice(0, 7)}`);
  await expect(page.getByTestId('site-calendar')).toBeVisible();
  await expect(page.getByTestId('calendar-row').filter({ hasText: name })).toHaveCount(0);
  expect((await page.request.post('/api/tournaments/publish/', { data: { ids: [id] } })).ok()).toBe(true);
  await page.reload();
  await expect(page.getByTestId('calendar-row').filter({ hasText: name })).toHaveCount(1);
});

test('гость видит рейтинг в рамке сайта: шапка и подвал сайта, без шапки кита', async ({ page }) => {
  await page.goto('/rating');
  await expect(page.getByTestId('site-chrome')).toBeVisible();
  await expect(page.getByTestId('rating-site-body')).toBeVisible();
  await expect(page.getByTestId('login-link')).toHaveCount(0);
  await expect(page.getByTestId('site-header').locator('[aria-current="page"]')).toHaveText('Рейтинг');
  await page.getByTestId('rating-card').first().click();
  await page.waitForURL(/\/rating\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('site-chrome')).toBeVisible();
  await expect(page.locator('footer')).toBeVisible();
});

test('рейтинг судей на сайте: карточки без входа, слагаемых и журнала в странице нет', async ({ page }) => {
  await page.goto('/rating');
  await page.locator('[data-testid="site-section-menu"][data-section="Рейтинг"]').click();
  await page.getByRole('dialog', { name: 'Рейтинг' }).getByRole('link', { name: 'Судьи' }).click();
  await page.waitForURL(/\/rating\/referees$/);
  const cards = page.getByTestId('public-referee-row');
  await expect(cards.first()).toBeVisible();
  const name = (await cards.first().getAttribute('data-name'))!;
  await page.getByTestId('public-referees-search').fill(name);
  await expect(cards.first()).toHaveAttribute('data-name', name);
  expect(await page.content()).not.toMatch(/"(lines|pending|s3)"/);
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('разделы сайта не шире экрана; календарь на телефоне — списком', async ({ page }) => {
    for (const url of ['/competitions', '/calendar', '/teams', '/rating']) {
      await page.goto(url);
      await expect(page.getByTestId('site-chrome')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(390);
    }
    await page.goto(`/calendar?month=${dayFromNow(10).slice(0, 7)}`);
    await expect(page.getByTestId('calendar-grid')).toBeHidden();
    await expect(page.getByTestId('calendar-row').filter({ hasText: EVENT })).toBeVisible();
    await page.screenshot({ path: 'test-results/site-calendar-phone.png', fullPage: true });
  });
});
