import { expect as baseExpect, test, type Browser, type Page, type TestInfo } from '@playwright/test';

import { E2E_ADMIN } from './global-setup';

/* Руководство, партнёры, баннер, контакты, обращения, поиск ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер,
   контакты, поиск»).

   Администратор федерации заводит строку в кабинете — это черновик, гостю её нет; «Опубликовать» — строка на
   странице сайта и на главной; правка и порядок видны гостю; «Снять» и «Удалить» — пропадает. Всё, что заводят
   проверки, — «[e2e] », его сносит засев в global-setup. Контакты проверка меняет и возвращает как было.
   Снимки — `SHOTS_DIR` (по умолчанию test-results/site-a). */

/** Dev-сервер собирает ручку при первом запросе (на webpack — десятки секунд), поэтому ожидания длиннее обычных:
 *  проверяется то же самое, просто дольше ждём ответа. */
const expect = baseExpect.configure({ timeout: 60_000 });
test.describe.configure({ timeout: 360_000 });

const SHOTS = (process.env.SHOTS_DIR ?? 'test-results/site-a').replace(/\/?$/, '/');

/** Картинка 2 × 2 PNG — настоящий файл: сервер проверяет расширение и кладёт файл в хранилище. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAANAAH/kzv9AAAAAElFTkSuQmCC', 'base64');

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(E2E_ADMIN.email);
  await page.getByLabel('Пароль').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === '/dashboard');
}

const guestPage = async (browser: Browser, info: TestInfo, viewport = { width: 1440, height: 900 }) =>
  (await browser.newContext({ baseURL: info.project.use.baseURL, viewport })).newPage();

/** Dev-сервер собирает ручку при первом запросе и при этом перезагружает открытые вкладки — открытая панель правки
 *  закрылась бы посреди проверки. Поэтому ручки списка собираются заранее, до открытия панели (несуществующий id —
 *  ответ 404, но ручка уже собрана). На собранном приложении это просто лишние запросы. */
async function warmRoutes(page: Page, kind: 'leaders' | 'partners' | 'banners') {
  const id = '00000000-0000-0000-0000-000000000000';
  await page.request.get(`/api/site/${kind}/`);
  await page.request.get(`/api/site/${kind}/${id}/`);
  for (const sub of ['publish', 'image', 'move']) await page.request.post(`/api/site/${kind}/${id}/${sub}/`, { data: {} });
}

const row = (page: Page, t: string, title: string) => page.locator(`[data-testid="${t}-row"][data-title="${title}"]`);


test('руководство: черновик не виден; опубликованная карточка с фото на /federation, правка и порядок доходят, удалённой нет', async ({ page, browser }, info) => {
  const last = `[e2e] Тестов ${Date.now()}`;
  // Гостевая страница открывается первой: dev-сервер собирает её до того, как открыта панель правки (сборка новой
  // страницы перезагружает открытые вкладки, и несохранённая форма пропала бы).
  const guest = await guestPage(browser, info);
  await guest.goto('/federation');
  await signIn(page);
  await warmRoutes(page, 'leaders');
  await page.goto('/dashboard/site/leaders');
  await expect(page.getByTestId('leaders')).toBeVisible();

  await page.getByTestId('leader-create').click();
  const editor = page.getByTestId('leader-editor');
  await editor.getByTestId('leader-field-last_name').fill(last);
  await editor.getByTestId('leader-field-first_name').fill('Тест Тестович');
  await editor.getByTestId('leader-field-position').fill('Советник');
  await editor.getByTestId('leader-field-bio').fill('Мастер спорта. В федерации с 2020 года.');
  await editor.getByTestId('leader-image-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await editor.getByTestId('leader-save').click();
  // Сохранено — превью уже из хранилища, а не выбранный файл.
  await expect(editor.getByTestId('leader-image')).toHaveAttribute('src', /\/media\/site\/leaders\//);
  await expect(editor.getByTestId('leader-editor-state')).toHaveText('Черновик');
  await page.screenshot({ path: SHOTS + 'admin-leader-editor-1440.png' });

  await guest.reload();
  await expect(guest.getByTestId('leader-card').filter({ hasText: last })).toHaveCount(0);

  await editor.getByTestId('leader-publish').click();
  await expect(editor.getByTestId('leader-editor-state')).toHaveText('Опубликовано');
  await guest.reload();
  const card = guest.getByTestId('leader-card').filter({ hasText: last });
  await expect(card.getByTestId('leader-position')).toHaveText('Советник');
  await expect(card.getByTestId('leader-bio')).toHaveText('Мастер спорта. В федерации с 2020 года.');
  await expect(card.getByTestId('leader-photo')).toHaveAttribute('src', /\/media\/site\/leaders\//);

  // Правка должности — сразу на сайте.
  await editor.getByTestId('leader-field-position').fill('Советник президента');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/api/site/leaders/') && r.ok()),
    editor.getByTestId('leader-save').click(),
  ]);
  await guest.reload();
  await expect(guest.getByTestId('leader-card').filter({ hasText: last }).getByTestId('leader-position')).toHaveText('Советник президента');
  await editor.getByRole('button', { name: 'Закрыть' }).click();
  await expect(editor).toBeHidden();

  // Порядок: новая — последней; «Выше» ставит её перед прежней предпоследней — и на сайте тоже.
  const names = async () => guest.getByTestId('leader-name').evaluateAll((els) => els.map((e) => e.firstChild?.textContent ?? ''));
  await guest.reload();
  const before = await names();
  expect(before.at(-1)).toBe(last);
  const titles = () => page.getByTestId('leader-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-title')));
  const at = (await titles()).indexOf(`${last} Тест Тестович`);
  await row(page, 'leader', `${last} Тест Тестович`).getByTestId('leader-up').click();
  await expect.poll(async () => (await titles()).indexOf(`${last} Тест Тестович`)).toBe(at - 1);
  await guest.reload();
  expect((await names()).at(-2)).toBe(last);
  await page.screenshot({ path: SHOTS + 'admin-leaders-1440.png' });

  // Удалить — карточки нет.
  await row(page, 'leader', `${last} Тест Тестович`).click();
  await editor.getByTestId('leader-delete').click();
  await page.getByTestId('leader-confirm-submit').click();
  await expect(row(page, 'leader', `${last} Тест Тестович`)).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByTestId('leader-card').filter({ hasText: last })).toHaveCount(0);
});

test('партнёры: категория и ссылка — на /partners и на главной; снятый пропадает с обеих', async ({ page, browser }, info) => {
  const name = `[e2e] Партнёр ${Date.now()}`;
  const guest = await guestPage(browser, info);
  await guest.goto('/partners');
  await signIn(page);
  await warmRoutes(page, 'partners');
  await page.goto('/dashboard/site/partners');
  await page.getByTestId('partner-create').click();
  const editor = page.getByTestId('partner-editor');
  await editor.getByTestId('partner-field-name').fill(name);
  await editor.getByTestId('partner-field-category').click();
  await page.getByRole('option', { name: 'Информационные партнёры' }).click();
  await editor.getByTestId('partner-field-url').fill('https://example.org/partner');
  await editor.getByTestId('partner-field-description').fill('Телеканал о спорте');
  await editor.getByTestId('partner-image-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  // Ссылка javascript: не принимается — ошибка у поля.
  await editor.getByTestId('partner-field-url').fill('javascript:alert(1)');
  await editor.getByTestId('partner-save').click();
  await expect(editor.getByTestId('partner-error')).toHaveText('Ссылка — адрес http(s)://…');
  await editor.getByTestId('partner-field-url').fill('https://example.org/partner');
  await editor.getByTestId('partner-publish').click();
  await expect(editor.getByTestId('partner-editor-state')).toHaveText('Опубликовано');
  await editor.getByRole('button', { name: 'Закрыть' }).click();
  await expect(row(page, 'partner', name)).toHaveAttribute('data-published', 'true');

  await guest.goto('/partners');
  const card = guest.locator('[data-testid="partner-group"][data-category="media"]').getByTestId('partner-card').filter({ hasText: name });
  await expect(card).toContainText('Телеканал о спорте');
  await expect(card.getByTestId('partner-link')).toHaveAttribute('href', 'https://example.org/partner');
  await expect(card.locator('img')).toHaveAttribute('src', /\/media\/site\/partners\//);
  await guest.goto('/');
  await expect(guest.locator('[data-testid="partner-band-group"][data-category="media"]').locator(`[data-name="${name}"]`)).toHaveCount(1);

  await row(page, 'partner', name).getByTestId('partner-toggle').click();
  await expect(row(page, 'partner', name)).toHaveAttribute('data-published', 'false');
  await guest.goto('/partners');
  await expect(guest.getByTestId('partner-card').filter({ hasText: name })).toHaveCount(0);
  await guest.goto('/');
  await expect(guest.locator(`[data-name="${name}"]`)).toHaveCount(0);
  await page.screenshot({ path: SHOTS + 'admin-partners-1440.png' });
});

test('баннер: опубликованные листаются на главной (ссылка, «вперёд», пауза); без баннеров — ближайший турнир', async ({ page, browser }, info) => {
  const stamp = Date.now();
  const first = `[e2e] Баннер ${stamp}`;
  const second = `[e2e] Второй баннер ${stamp}`;
  await signIn(page);
  await warmRoutes(page, 'banners');
  await page.goto('/dashboard/site/banners');
  await expect(page.getByTestId('banners')).toBeVisible();
  const othersPublished = await page.locator('[data-testid="banner-row"][data-published="true"]').count();

  const editor = page.getByTestId('banner-editor');
  for (const [title, link] of [[first, '/competitions'], [second, 'https://example.org']]) {
    await page.getByTestId('banner-create').click();
    await editor.getByTestId('banner-field-title').fill(title);
    await editor.getByTestId('banner-field-description').fill('Ежегодный турнир сильнейших');
    await editor.getByTestId('banner-field-link_url').fill(link);
    await editor.getByTestId('banner-field-link_label').fill('К соревнованиям');
    await editor.getByTestId('banner-image-input').setInputFiles({ name: 'banner.png', mimeType: 'image/png', buffer: PNG });
    await editor.getByTestId('banner-publish').click();
    await expect(editor.getByTestId('banner-editor-state')).toHaveText('Опубликовано');
    await editor.getByRole('button', { name: 'Закрыть' }).click();
    await expect(editor).toBeHidden();
  }

  const guest = await guestPage(browser, info);
  await guest.goto('/');
  const banners = guest.getByTestId('hero-banners');
  await expect(banners).toBeVisible();
  // Есть свои баннеры — новостей в первом экране нет ✳ 04.12.2026.
  await expect(guest.getByTestId('hero-news')).toHaveCount(0);
  const slides = banners.getByTestId('hero-slide');
  await expect(slides).toHaveCount(othersPublished + 2);
  const mine = slides.filter({ hasText: first });
  await expect(mine.getByTestId('hero-banner-link')).toHaveAttribute('href', '/competitions');
  await expect(mine.locator('img')).toHaveAttribute('src', /\/media\/site\/banners\//);
  await expect(slides.filter({ hasText: second }).getByTestId('hero-banner-link')).toHaveAttribute('target', '_blank');

  // Пауза останавливает листание; «вперёд» переключает слайд.
  await banners.getByTestId('hero-pause').click();
  await expect(banners.getByTestId('hero-pause')).toHaveAttribute('aria-label', 'Листать');
  const active = banners.locator('[data-testid="hero-slide"][data-active="true"]');
  const was = await active.getAttribute('aria-label');
  await banners.getByTestId('hero-next').click();
  await expect(active).not.toHaveAttribute('aria-label', was ?? '');
  await expect(active).toHaveCount(1);
  // Скрытые слайды недоступны клавиатуре и читалке.
  await expect(banners.locator('[data-testid="hero-slide"][data-active="false"]').first()).toHaveAttribute('aria-hidden', 'true');
  // Перейти на свой слайд точкой — показать на снимке.
  await banners.getByRole('button', { name: new RegExp(`: ${first.replace(/[[\]]/g, '\\$&')}$`) }).click();
  await expect(mine).toHaveAttribute('data-active', 'true');
  await guest.screenshot({ path: SHOTS + 'landing-banner-1440.png' });
  await guest.setViewportSize({ width: 390, height: 844 });
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await guest.screenshot({ path: SHOTS + 'landing-banner-390.png' });

  // Удалить оба — без чужих баннеров в первом экране снова последние новости.
  for (const title of [first, second]) {
    await row(page, 'banner', title).click();
    await editor.getByTestId('banner-delete').click();
    await page.getByTestId('banner-confirm-submit').click();
    await expect(row(page, 'banner', title)).toHaveCount(0);
  }
  await guest.goto('/');
  if (othersPublished === 0) {
    await expect(guest.getByTestId('hero-banners')).toHaveCount(0);
    await expect(guest.getByTestId('hero-news').getByTestId('hero-story').first()).toHaveAttribute('data-active', 'true');
  } else {
    await expect(guest.getByTestId('hero-slide')).toHaveCount(othersPublished);
  }
});

test('контакты: правка администратора — на странице «Контакты», в подвале и на главной; журнал', async ({ page, browser }, info) => {
  await signIn(page);
  const original = await (await page.request.get('/api/site/settings/')).json();
  try {
    await page.goto('/dashboard/site/contacts');
    const form = page.getByTestId('contacts-editor');
    await form.getByTestId('contacts-field-address').fill('[e2e] г. Астана, ул. Проверочная 1');
    await form.getByTestId('contacts-field-phones').fill('+7 (7172) 00 00 01\n+7 (7172) 00 00 02');
    await form.getByTestId('contacts-field-email').fill('e2e@ttfrk.kz');
    await form.getByTestId('contacts-field-lat').fill('51,128');
    await form.getByTestId('contacts-field-lng').fill('71.430');
    await form.getByTestId('contacts-field-telegram').fill('javascript:alert(1)');
    await form.getByTestId('contacts-save').click();
    await expect(form.getByTestId('contacts-error')).toBeVisible();
    await form.getByTestId('contacts-field-telegram').fill('https://t.me/ttfrk_e2e');
    await form.getByTestId('contacts-save').click();
    await expect(form.getByTestId('contacts-saved')).toHaveText('Сохранено');
    await expect(form.getByTestId('contacts-field-lat')).toHaveValue('51.128');
    await page.screenshot({ path: SHOTS + 'admin-contacts-1440.png', fullPage: true });

    const guest = await guestPage(browser, info);
    await guest.goto('/contacts');
    await expect(guest.getByTestId('contacts-address')).toContainText('[e2e] г. Астана, ул. Проверочная 1');
    await expect(guest.getByTestId('contacts-phones').locator('a')).toHaveText(['+7 (7172) 00 00 01', '+7 (7172) 00 00 02']);
    await expect(guest.getByTestId('contacts-phones').locator('a').first()).toHaveAttribute('href', 'tel:+77172000001');
    await expect(guest.getByTestId('contacts-email').locator('a')).toHaveAttribute('href', 'mailto:e2e@ttfrk.kz');
    await expect(guest.getByTestId('contacts-social-telegram')).toHaveAttribute('href', 'https://t.me/ttfrk_e2e');
    await expect(guest.getByTestId('contact-map')).toBeVisible();
    await expect(guest.getByTestId('contact-map-pin')).toBeVisible();
    await expect(guest.getByTestId('site-footer-contacts')).toContainText('e2e@ttfrk.kz');
    await expect(guest.getByTestId('social-telegram')).toHaveAttribute('href', 'https://t.me/ttfrk_e2e');
    await guest.goto('/');
    await expect(guest.getByTestId('site-contacts-block').getByTestId('contacts-email')).toContainText('e2e@ttfrk.kz');

    // Журнал: «было → стало» по почте.
    await page.goto('/dashboard/log');
    const entry = page.locator('[data-testid="log-row"][data-action="site_contacts_changed"]').first();
    await expect(entry).toContainText('Изменил контакты сайта');
    await expect(entry).toContainText('e2e@ttfrk.kz');
  } finally {
    const put = await page.request.put('/api/site/settings/', {
      data: { contacts: { ...original.contacts, lat: original.contacts.lat ?? '', lng: original.contacts.lng ?? '' }, social: original.social },
    });
    expect(put.status()).toBe(200);
  }
});

test('обратная связь: сообщение доходит до «Обращений»; ловушка и предел с адреса отказывают', async ({ page, browser }, info) => {
  const stamp = Date.now();
  const name = `[e2e] Гость ${stamp}`;
  // Свой адрес на каждый прогон: предел считается по адресу, а прогоны идут чаще, чем раз в 10 минут.
  const ip = `198.51.${Math.floor(stamp / 256) % 256}.${stamp % 256}`;
  const guest = await guestPage(browser, info);
  await guest.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
  await guest.goto('/contacts');
  const form = guest.getByTestId('feedback-form');

  // Без контакта — ошибка у поля, ничего не ушло.
  await form.getByTestId('feedback-name').fill(name);
  await form.getByTestId('feedback-message').fill('Как записать ребёнка в секцию?');
  await form.getByTestId('feedback-submit').click();
  await expect(form.getByTestId('feedback-error-email')).toHaveText('Укажите почту или телефон.');

  await form.getByTestId('feedback-email').fill('guest@example.kz');
  await form.getByTestId('feedback-submit').click();
  await expect(guest.getByTestId('feedback-sent')).toBeVisible();

  // Ловушка заполнена (так делает программа) — отказ.
  await guest.getByTestId('feedback-again').click();
  await form.getByTestId('feedback-name').fill(name + ' бот');
  await form.getByTestId('feedback-email').fill('bot@example.kz');
  await form.getByTestId('feedback-message').fill('Купите');
  await form.getByTestId('feedback-website').fill('http://spam.example', { force: true });
  await form.getByTestId('feedback-submit').click();
  await expect(form.getByTestId('feedback-error')).toHaveText('Сообщение не отправлено.');

  // Ещё два с того же адреса проходят (всего три), четвёртое — отказ.
  await form.getByTestId('feedback-website').fill('', { force: true });
  for (let i = 0; i < 2; i++) {
    await form.getByTestId('feedback-name').fill(`${name} ${i + 2}`);
    await form.getByTestId('feedback-submit').click();
    await expect(guest.getByTestId('feedback-sent')).toBeVisible();
    await guest.getByTestId('feedback-again').click();
    await form.getByTestId('feedback-email').fill('guest@example.kz');
    await form.getByTestId('feedback-message').fill('Ещё вопрос');
  }
  await form.getByTestId('feedback-name').fill(`${name} 4`);
  await form.getByTestId('feedback-submit').click();
  await expect(form.getByTestId('feedback-error')).toHaveText('Слишком много сообщений. Попробуйте позже.');
  await guest.screenshot({ path: SHOTS + 'contacts-feedback-error-1440.png', fullPage: true });

  // Кабинет: сообщение в «Новых», «Обработано» — уходит из них.
  await signIn(page);
  await page.goto('/dashboard/site/feedback');
  const mine = page.getByTestId('feedback-row').filter({ has: page.getByTestId('feedback-name').getByText(name, { exact: true }) });
  await expect(mine.getByTestId('feedback-message')).toHaveText('Как записать ребёнка в секцию?');
  await expect(page.getByTestId('feedback-row').filter({ hasText: name + ' бот' })).toHaveCount(0);
  await expect(page.getByTestId('feedback-row').filter({ hasText: `${name} 4` })).toHaveCount(0);
  await page.screenshot({ path: SHOTS + 'admin-feedback-1440.png' });
  await mine.getByTestId('feedback-toggle').click();
  await expect(mine).toHaveCount(0);
});

test('поиск: находит новость, спортсмена и соревнование; строка ведёт на свою страницу', async ({ page, request }) => {
  // Спортсмен — первый в публичном листе.
  const list = (await (await request.get('/api/rating/?page_size=1')).json()) as { results: { user_id: string; name: string }[] };
  const athlete = list.results[0];
  const surname = athlete.name.split(' ')[0];
  await page.goto('/search?q=' + encodeURIComponent(surname));
  const athletes = page.locator('[data-testid="search-group"][data-group="athletes"]');
  await expect(athletes.locator(`a[href="/rating/${athlete.user_id}"]`)).toHaveCount(1);

  // Новость — первая в ленте сайта.
  await page.goto('/news');
  const newsTitle = (await page.getByTestId('news-card-title').first().textContent())!.trim();
  await page.goto('/search');
  await page.getByTestId('search-input').fill(newsTitle);
  await page.getByTestId('search-submit').click();
  await page.waitForURL((url) => url.pathname === '/search' && url.searchParams.get('q') === newsTitle);
  const news = page.locator('[data-testid="search-group"][data-group="news"]');
  await expect(news.getByTestId('search-hit-title').filter({ hasText: newsTitle }).first()).toBeVisible();

  // Соревнование — показательный турнир засева (опубликован).
  await page.goto('/search?q=' + encodeURIComponent('Костанайской'));
  const comps = page.locator('[data-testid="search-group"][data-group="competitions"]');
  const hit = comps.getByTestId('search-hit').filter({ hasText: '[demo] Кубок Костанайской области' });
  await expect(hit).toHaveCount(1);
  await page.screenshot({ path: SHOTS + 'search-1440.png', fullPage: true });
  await hit.locator('a').click();
  await page.waitForURL(/\/competitions\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('site-page-title')).toContainText('Кубок Костанайской области');

  // Короткий запрос и пустой результат.
  await page.goto('/search?q=' + encodeURIComponent('я'));
  await expect(page.getByTestId('search-short')).toBeVisible();
  await page.goto('/search?q=' + encodeURIComponent('zzqqxxnothing'));
  await expect(page.getByTestId('search-empty')).toBeVisible();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ['/federation', '/partners', '/contacts', '/search?q=%D0%BA%D1%83%D0%B1%D0%BE%D0%BA', '/']) {
    test(`${path} не шире экрана`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      const name = path === '/' ? 'landing' : path.slice(1).split('?')[0];
      await page.screenshot({ path: `${SHOTS}${name}-390.png`, fullPage: true });
    });
  }
});
