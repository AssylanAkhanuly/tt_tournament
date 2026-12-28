import { expect as baseExpect, test, type APIRequestContext, type Page } from '@playwright/test';

import { E2E_ADMIN } from './global-setup';

/** Первую сборку страницы кабинета dev-сервер делает дольше обычных 10 с. */
const expect = baseExpect.configure({ timeout: 30_000 });

/* Документы и галерея сайта ✳ (03.12.2026, SITE.md «Документы и галерея»).

   - Документ: администратор заводит его в кабинете (категория, год, PDF), публикует, заменяет файл — прежний
     виден в «Прежних версиях». Гость отбирает по категории и году, скачивает новый файл и прежнюю версию.
   - Альбом: заводит, загружает два снимка (подпись, «можно скачать» у второго), публикует — альбом первым в
     галерее и на главной; на странице альбома просмотр листается клавишами, «Скачать» — только у разрешённого.
   - Видео: ссылка YouTube разбирается сразу (кадр ролика), чужая — ошибка; гостю кадр, плеер — по нажатию.
   Всё своё — «[e2e] »; прогон сносит оставшееся от прошлых сам (засев сайт не трогает). */

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(E2E_ADMIN.email);
  await page.getByLabel('Пароль').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === '/dashboard');
}

/** Остатки прошлых прогонов — через ручки кабинета. */
async function cleanup(request: APIRequestContext) {
  const gone = async (list: string, item: (id: string) => string) => {
    const rows = (await (await request.get(list)).json()) as { id: string; title: string }[];
    for (const r of rows.filter((r) => r.title.startsWith('[e2e] '))) await request.delete(item(r.id));
  };
  await gone('/api/site/documents/', (id) => `/api/site/documents/${id}/`);
  await gone('/api/site/gallery/albums/', (id) => `/api/site/gallery/albums/${id}/`);
  await gone('/api/site/gallery/videos/', (id) => `/api/site/gallery/videos/${id}/`);
}

/** Ручки dev-сервер собирает при первом вызове, и сборка дольше ожидания проверки: прогреваем заранее (без
 *  входа — 401/404, но маршрут уже собран). */
test.beforeAll(async ({ request }) => {
  test.setTimeout(240_000);
  const zero = '00000000-0000-0000-0000-000000000000';
  for (const url of [
    '/api/site/documents/', `/api/site/documents/${zero}/`, `/api/site/documents/${zero}/publish/`, `/api/site/documents/${zero}/file/`,
    '/api/site/gallery/albums/', `/api/site/gallery/albums/${zero}/`, `/api/site/gallery/albums/${zero}/publish/`, `/api/site/gallery/albums/${zero}/photos/`,
    `/api/site/gallery/albums/${zero}/order/`, `/api/site/gallery/photos/${zero}/`, '/api/site/gallery/videos/', `/api/site/gallery/videos/${zero}/`,
    `/api/site/gallery/videos/${zero}/publish/`, '/api/site/gallery/tournaments/',
  ]) await request.post(url, { timeout: 120_000 });
});

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n% ${text}\n%%EOF\n`);
/** Снимок 2 × 2 PNG — настоящий файл: сервер смотрит на первые байты. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAANAAH/kzv9AAAAAElFTkSuQmCC', 'base64');

const SHOTS = 'test-results/site-media/';

async function noOverflow(page: Page, url: string, shot: string) {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: SHOTS + shot, fullPage: true });
}

test('документ: заведён, опубликован, файл заменён с историей; гость отбирает и скачивает', async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const title = `[e2e] Антидопинговый регламент ${Date.now()}`;
  await signIn(page);
  await cleanup(page.request);

  await page.goto('/dashboard/site/documents');
  await expect(page.getByTestId('doc-row').first()).toBeVisible();
  await page.getByTestId('doc-create').click();
  const dialog = page.getByTestId('doc-dialog');
  await dialog.getByTestId('doc-field-title').fill(title);
  await dialog.getByTestId('doc-field-category').click();
  await page.getByRole('option', { name: 'Антидопинговые документы', exact: true }).click();
  await dialog.getByTestId('doc-field-year').fill('2019');
  // Не тот файл — отказ сервера у поля.
  await dialog.getByTestId('doc-file-input').setInputFiles({ name: 'photo.pdf', mimeType: 'application/pdf', buffer: PNG });
  await dialog.getByTestId('doc-save').click();
  await expect(dialog).toContainText('Файл не похож на PDF.');
  await dialog.getByTestId('doc-file-input').setInputFiles({ name: 'Регламент.pdf', mimeType: 'application/pdf', buffer: pdf('first') });
  await expect(dialog.getByTestId('doc-picked')).toContainText('Регламент.pdf');
  await dialog.getByTestId('doc-publish').click();
  await expect(dialog.getByTestId('doc-dialog-state')).toHaveText('Опубликовано');
  await expect(dialog.getByTestId('doc-current-file')).toHaveText('Регламент.pdf');
  await expect(dialog.getByTestId('doc-versions')).toHaveCount(0);

  // Замена файла: прежний — в «Прежних версиях».
  await dialog.getByTestId('doc-replace-input').setInputFiles({ name: 'Регламент (ред. 2).pdf', mimeType: 'application/pdf', buffer: pdf('second') });
  await expect(dialog.getByTestId('doc-current-file')).toHaveText('Регламент (ред. 2).pdf');
  await expect(dialog.getByTestId('doc-version')).toHaveCount(1);
  await expect(dialog.getByTestId('doc-version')).toContainText('Регламент.pdf');
  await page.screenshot({ path: SHOTS + 'admin-document.png' });
  await dialog.getByRole('heading').first().click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('doc-row').filter({ hasText: title })).toHaveAttribute('data-published', 'true');
  await page.screenshot({ path: SHOTS + 'admin-documents.png' });

  // Гость: отбор по категории, потом по году.
  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await guest.goto('/documents');
  await expect(guest.getByTestId('doc-item').first()).toBeVisible();
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: SHOTS + 'documents.png', fullPage: true });
  await guest.getByTestId('docs-category-antidoping').click();
  await guest.waitForURL('**/documents?category=antidoping');
  await expect(guest.getByTestId('docs-category-antidoping')).toHaveAttribute('data-active', 'true');
  const cats = await guest.getByTestId('doc-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-category')));
  expect(cats.length).toBeGreaterThan(0);
  expect(new Set(cats)).toEqual(new Set(['antidoping']));
  await guest.getByTestId('docs-filter').click();
  await guest.locator('[data-testid="docs-filter-group"][data-group="year"]').hover();
  await guest.locator('[data-testid="docs-filter-option"][data-group="year"][data-value="2019"]').click();
  await guest.waitForURL('**/documents?category=antidoping&year=2019');
  const years = await guest.getByTestId('doc-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-year')));
  expect(new Set(years)).toEqual(new Set(['2019']));
  const row = guest.getByTestId('doc-item').filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('doc-item-meta')).toContainText('Антидопинговые документы');
  // Поиск сужает до своего документа.
  await guest.getByTestId('docs-search-input').fill('Антидопинговый регламент');
  await guest.getByTestId('docs-search-input').press('Enter');
  await guest.waitForURL(/q=/);
  await expect(guest.getByTestId('doc-item')).toHaveCount(1);

  // Скачать: новый файл с исходным именем; в истории — прежний.
  const [download] = await Promise.all([guest.waitForEvent('download'), row.getByTestId('doc-item-download').click()]);
  expect(download.suggestedFilename()).toBe('Регламент (ред. 2).pdf');
  expect((await (await guest.request.get((await row.getByTestId('doc-item-download').getAttribute('href'))!)).text())).toContain('second');
  await row.getByTestId('doc-item-history').locator('summary').click();
  await expect(row.getByTestId('doc-item-version')).toHaveCount(1);
  const oldHref = await row.getByTestId('doc-item-version-link').getAttribute('href');
  expect(oldHref).toMatch(/\?version=/);
  expect(await (await guest.request.get(oldHref!)).text()).toContain('first');
  await guest.screenshot({ path: SHOTS + 'documents-filtered.png', fullPage: true });

  // Телефон.
  await guest.setViewportSize({ width: 390, height: 844 });
  await noOverflow(guest, '/documents', 'documents-phone.png');

  // Удалить — с подтверждением; гостю файла больше нет.
  await page.getByTestId('doc-row').filter({ hasText: title }).getByTestId('doc-title').click();
  await page.getByTestId('doc-dialog').getByTestId('doc-delete').click();
  await page.getByTestId('doc-confirm-submit').click();
  await expect(page.getByTestId('doc-row').filter({ hasText: title })).toHaveCount(0);
  await page.goto('/dashboard/log');
  await expect(page.locator('[data-testid="log-row"][data-action="document_replaced"]').first()).toContainText(title);
});

test('альбом: снимки, публикация, галерея и главная, просмотр с клавишами и разрешённым скачиванием', async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const title = `[e2e] Альбом ${Date.now()}`;
  await signIn(page);
  await cleanup(page.request);

  await page.goto('/dashboard/site/gallery');
  await expect(page.getByTestId('album-row').first()).toBeVisible();
  await page.screenshot({ path: SHOTS + 'admin-albums.png' });
  await page.getByTestId('album-create').click();
  await page.waitForURL('**/dashboard/site/gallery/new');
  await page.getByTestId('album-field-title').fill(title);
  await page.getByTestId('album-field-description').fill('Финальный день турнира.');
  await page.getByTestId('album-save').click();
  await expect(page.getByTestId('album-photos')).toBeVisible();
  expect(page.url()).toMatch(/\/dashboard\/site\/gallery\/[0-9a-f-]{36}$/);

  // Пустой альбом не публикуется.
  await page.getByTestId('album-publish').click();
  await expect(page.getByTestId('album-error')).toHaveText('Добавьте хотя бы одно фото.');

  await page.getByTestId('album-photo-input').setInputFiles([
    { name: 'final-1.png', mimeType: 'image/png', buffer: PNG },
    { name: 'final-2.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await expect(page.getByTestId('album-photo')).toHaveCount(2);
  await expect(page.getByTestId('album-photo').first()).toHaveAttribute('data-cover', 'true');
  await page.getByTestId('album-photo').first().getByTestId('album-photo-caption').fill('Финал');
  await page.getByTestId('album-photo').first().getByTestId('album-photo-caption').blur();
  await page.getByTestId('album-photo').nth(1).getByTestId('album-photo-downloadable').click();
  await page.waitForLoadState('networkidle');
  await page.getByTestId('album-publish').click();
  await expect(page.getByTestId('album-state')).toHaveText('Опубликовано');
  await page.screenshot({ path: SHOTS + 'admin-album.png', fullPage: true });
  const href = await page.getByTestId('album-open-site').getAttribute('href');

  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  // Галерея: первым.
  await guest.goto('/gallery');
  await expect(guest.getByTestId('album-card-title').first()).toHaveText(title);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: SHOTS + 'gallery.png', fullPage: true });
  // Главная: «Галерея» — обложки дугой ✳ 20.12.2026, наш альбом — последний, значит посередине.
  await guest.goto('/');
  const block = guest.getByTestId('preview-gallery');
  await expect(block.locator('[data-testid="preview-album"][data-offset="0"]')).toHaveAttribute('aria-label', title);
  await block.scrollIntoViewIfNeeded();
  await guest.waitForLoadState('networkidle');
  await block.screenshot({ path: SHOTS + 'landing-gallery.png' });

  // Страница альбома и просмотр.
  await block.getByTestId('album-card').first().click();
  await guest.waitForURL('**' + href);
  await expect(guest.getByTestId('site-page-title')).toHaveText(title);
  await expect(guest.getByTestId('album-photo-open')).toHaveCount(2);
  await guest.getByTestId('album-photo-open').first().click();
  const box = guest.getByTestId('lightbox');
  await expect(box.getByTestId('lightbox-counter')).toHaveText('1 / 2');
  await expect(box.getByTestId('lightbox-caption')).toHaveText('Финал');
  await expect(box.getByTestId('lightbox-download')).toHaveCount(0);
  await guest.keyboard.press('ArrowRight');
  await expect(box.getByTestId('lightbox-counter')).toHaveText('2 / 2');
  await expect(box.getByTestId('lightbox-download')).toBeVisible();
  await expect(box.getByTestId('lightbox-download')).toHaveAttribute('href', /\/media\/site\/gallery\//);
  await guest.screenshot({ path: SHOTS + 'lightbox.png' });
  await guest.keyboard.press('ArrowLeft');
  await expect(box.getByTestId('lightbox-counter')).toHaveText('1 / 2');
  await box.getByTestId('lightbox-prev').click();
  await expect(box.getByTestId('lightbox-counter')).toHaveText('2 / 2');
  await guest.keyboard.press('Escape');
  await expect(guest.getByTestId('lightbox')).toHaveCount(0);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: SHOTS + 'album.png', fullPage: true });

  await guest.setViewportSize({ width: 390, height: 844 });
  await noOverflow(guest, href!, 'album-phone.png');
  await noOverflow(guest, '/gallery', 'gallery-phone.png');
  await noOverflow(guest, '/', 'landing-phone.png');

  // Снять с публикации — альбома нет ни в галерее, ни по адресу.
  await page.getByTestId('album-unpublish').click();
  await expect(page.getByTestId('album-state')).toHaveText('Черновик');
  await guest.goto(href!);
  await expect(guest.getByTestId('site-not-found')).toBeVisible();
  await page.getByTestId('album-delete').click();
  await page.getByTestId('album-confirm-submit').click();
  await page.waitForURL('**/dashboard/site/gallery');
});

test('видео: ссылка YouTube разбирается, гостю — кадр, плеер по нажатию', async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const title = `[e2e] Трансляция ${Date.now()}`;
  await signIn(page);
  await cleanup(page.request);

  await page.goto('/dashboard/site/gallery?view=video');
  await page.getByTestId('video-create').click();
  const dialog = page.getByTestId('video-dialog');
  await dialog.getByTestId('video-field-url').fill('https://vimeo.com/123');
  await expect(dialog.getByTestId('video-url-error')).toHaveText('Нужна ссылка на ролик YouTube.');
  await dialog.getByTestId('video-field-url').fill('https://www.youtube.com/shorts/aqz-KE-bpKQ');
  await expect(dialog.getByTestId('video-preview')).toHaveAttribute('data-youtube-id', 'aqz-KE-bpKQ');
  await dialog.getByTestId('video-field-url').fill('https://youtu.be/dQw4w9WgXcQ?si=share');
  await expect(dialog.getByTestId('video-preview')).toHaveAttribute('data-youtube-id', 'dQw4w9WgXcQ');
  await dialog.getByTestId('video-field-title').fill(title);
  await dialog.getByTestId('video-field-live').click();
  await expect(dialog.getByTestId('video-field-live')).toHaveAttribute('data-selected', 'true');
  await dialog.getByTestId('video-save').click();
  await expect(dialog.getByTestId('video-dialog-state')).toHaveText('Черновик');
  await dialog.getByTestId('video-publish').click();
  await expect(dialog.getByTestId('video-dialog-state')).toHaveText('Опубликовано');
  await page.screenshot({ path: SHOTS + 'admin-video.png' });
  await dialog.getByRole('heading').first().click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('video-row').filter({ hasText: title })).toHaveAttribute('data-published', 'true');

  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await guest.goto('/videos');
  const card = guest.getByTestId('video-card').filter({ hasText: title });
  await expect(card).toHaveAttribute('data-youtube-id', 'dQw4w9WgXcQ');
  await expect(card.getByTestId('video-live')).toBeVisible();
  await expect(card.getByTestId('video-iframe')).toHaveCount(0);
  await card.getByTestId('video-play').click();
  await expect(card.getByTestId('video-iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1');
  await guest.goto('/');
  await expect(guest.getByTestId('site-videos').getByTestId('video-card-title').first()).toHaveText(title);
  await guest.getByTestId('site-videos').scrollIntoViewIfNeeded();
  await guest.waitForLoadState('networkidle');
  await guest.getByTestId('site-videos').screenshot({ path: SHOTS + 'landing-video.png' });
  await guest.setViewportSize({ width: 390, height: 844 });
  await noOverflow(guest, '/videos', 'videos-phone.png');

  await page.getByTestId('video-row').filter({ hasText: title }).click();
  await page.getByTestId('video-dialog').getByTestId('video-delete').click();
  await page.getByTestId('video-confirm-submit').click();
  await expect(page.getByTestId('video-row').filter({ hasText: title })).toHaveCount(0);
});

test('порядок документов: перетащили карточку — гость видит тот же порядок', async ({ page, browser }) => {
  const stamp = Date.now();
  const ids: string[] = [];
  for (const n of ['первый', 'второй']) {
    const r = await page.request.post('/api/site/documents/', {
      multipart: { title: `[e2e] Порядок ${stamp} ${n}`, category: 'other', published_on: '2026-12-28', file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf('x') } },
    });
    const { id } = await r.json();
    ids.push(id);
    await page.request.post(`/api/site/documents/${id}/publish/`, { data: { published: true } });
  }
  await page.goto('/dashboard/site/documents');
  const titles = page.getByTestId('doc-title').filter({ hasText: `Порядок ${stamp}` });
  // Новый документ — первым.
  await expect(titles).toHaveText([/второй/, /первый/]);
  const [a, b] = await Promise.all([page.getByTestId('doc-row').nth(0).boundingBox(), page.getByTestId('doc-row').nth(1).boundingBox()]);
  await page.mouse.move(a!.x + a!.width / 2, a!.y + 60);
  await page.mouse.down();
  await page.mouse.move(a!.x + a!.width / 2 + 12, a!.y + 66, { steps: 3 });
  await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2, { steps: 12 });
  const saved = page.waitForResponse((r) => r.url().includes('/api/site/documents/order/'));
  await page.mouse.up();
  expect((await saved).status()).toBe(200);
  await expect(titles).toHaveText([/первый/, /второй/]);
  const guest = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await guest.goto('/documents');
  await expect(guest.getByTestId('doc-item').filter({ hasText: `Порядок ${stamp}` })).toHaveText([/первый/, /второй/]);
  for (const id of ids) await page.request.delete(`/api/site/documents/${id}/`);
});
