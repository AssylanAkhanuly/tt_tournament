import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_PLAYER } from './global-setup';

/* Новости сайта ✳ (30.11.2026, SITE.md «Новости»; flows/01 Э1.8, Э1.14).

   Администратор федерации заводит новость в кабинете (заголовок, дата, анонс, текст абзацами, обложка) —
   это черновик: гостю её нет ни в ленте, ни по адресу. «Опубликовать» — новость первой в блоке главной, в
   ленте `/news` и на своей странице с абзацами текста; в журнале — «Опубликовал новость». «Снять» — адрес
   снова 404. Новость — «[e2e] », её сносит засев в global-setup. */

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

/** Обложка 2 × 2 PNG — настоящий файл, не заглушка: сервер проверяет расширение и кладёт файл в хранилище. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAANAAH/kzv9AAAAAElFTkSuQmCC', 'base64');

test('черновик не виден гостю; опубликованная — на главной, в ленте и своей страницей; снятая — 404', async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const title = `[e2e] Новость ${Date.now()}`;

  await signIn(page, E2E_ADMIN);
  await page.waitForURL((url) => url.pathname === '/dashboard');
  // В меню администратора федерации разделов сайта нет ✳ 29.12.2026 — они у технического админа.
  await expect(page.locator('aside').getByText('Обращения', { exact: true })).toBeVisible();
  await expect(page.locator('aside').getByText('Новости', { exact: true })).toHaveCount(0);
  await page.goto('/dashboard/news');
  await expect(page.getByTestId('news-row').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/news/admin-list.png' });

  // Новая — форма редактора.
  await page.getByTestId('news-create').click();
  await page.waitForURL('**/dashboard/news/new');
  await page.getByTestId('news-field-title').fill(title);
  await page.getByTestId('news-field-lead').fill('Анонс сквозной проверки');
  await page.getByTestId('news-field-body').fill('Первый абзац новости.\n\nВторой абзац — <b>не тег</b>.');
  await page.getByTestId('news-cover-input').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('news-cover')).toBeVisible();
  await page.getByTestId('news-save').click();
  await page.waitForURL((url) => /\/dashboard\/news\/[0-9a-f-]{36}$/.test(url.pathname));
  await expect(page.getByTestId('news-publish')).toHaveAttribute('data-published', 'false');
  await expect(page.getByTestId('news-save')).toBeDisabled();
  await expect(page.getByTestId('news-cover')).toHaveAttribute('src', /\/media\/news\//);
  await page.screenshot({ path: 'test-results/news/editor-draft.png', fullPage: true });

  // К черновику комментариев нет: они вышли бы на сайт вместе с ним ✳ 12.12.2026.
  await page.getByTestId('news-side-comments').click();
  await expect(page.getByTestId('comments-empty')).toBeVisible();
  await expect(page.getByTestId('comment-input')).toHaveCount(0);

  // Гость — второе окно: черновика нет нигде.
  const guest = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await guest.goto('/news?q=' + encodeURIComponent(title));
  await expect(guest.getByTestId('news-feed-empty')).toBeVisible();

  // Публикация.
  await page.getByTestId('news-publish').click();
  await expect(page.getByTestId('news-publish')).toHaveText('Опубликовано');
  await page.getByTestId('news-side-info').click();
  const href = await page.getByTestId('news-open-site').getAttribute('href');
  expect(href).toMatch(/^\/news\/e2e-novost-\d+$/);

  // Главная: новость — крупной, первой в «Новостях» ✳ 20.12.2026.
  await guest.goto('/');
  await expect(guest.getByTestId('preview-news-title').first()).toHaveText(title);
  // Лента: первой, с анонсом.
  await guest.goto('/news');
  await expect(guest.getByTestId('news-card-title').first()).toHaveText(title);
  await expect(guest.getByTestId('news-card').first()).toContainText('Анонс сквозной проверки');
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/news/feed.png' });
  // Страница новости: два абзаца, разметка из текста экранирована, обложка из хранилища.
  await guest.getByTestId('news-card').first().click();
  await guest.waitForURL('**' + href);
  await expect(guest.getByTestId('site-page-title')).toHaveText(title);
  const body = guest.getByTestId('news-article-body');
  await expect(body.locator('p')).toHaveCount(2);
  await expect(body.locator('p').nth(1)).toHaveText('Второй абзац — <b>не тег</b>.');
  await expect(body.locator('b')).toHaveCount(0);
  await expect(guest.getByTestId('news-article-cover')).toHaveAttribute('src', /\/media\/news\//);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/news/article.png', fullPage: true });

  // Комментарии: гость видит приглашение войти; вошёл — вернулся сюда же, написал, ответ виден другому гостю сразу.
  await expect(guest.getByTestId('comment-input')).toHaveCount(0);
  await guest.getByTestId('comment-login').click();
  await guest.waitForURL(/\/login/);
  await guest.getByLabel('Эл. почта').fill(E2E_PLAYER.email);
  await guest.getByLabel('Пароль').fill(E2E_PLAYER.password);
  await guest.getByRole('button', { name: 'Войти' }).click();
  await guest.waitForURL('**' + href + '#comments');
  await guest.getByTestId('comment-input').fill('Было здорово');
  await guest.getByTestId('comment-input').press('Enter');
  await expect(guest.getByTestId('comment').getByTestId('comment-text')).toHaveText('Было здорово');
  await guest.getByTestId('comment-reply-to').click();
  await guest.getByTestId('comment-input').fill('Ждём следующий');
  await guest.getByTestId('comment-send').click();
  await expect(guest.getByTestId('comment-reply').getByTestId('comment-text')).toHaveText('Ждём следующий');
  const stranger = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  await stranger.goto(href!);
  await expect(stranger.getByTestId('comments-count')).toHaveText('2');
  await expect(stranger.getByTestId('comment-delete')).toHaveCount(0);

  // Телефон: страница не шире экрана.
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.reload();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/news/article-phone.png' });
  await guest.goto('/news');
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await guest.waitForLoadState('networkidle');
  await guest.screenshot({ path: 'test-results/news/feed-phone.png' });

  // Журнал: «Опубликовал новость».
  await page.goto('/dashboard/log');
  await expect(page.locator('[data-testid="log-row"][data-action="news_published"]').first()).toContainText(title);

  // Снять с публикации — адрес снова 404, в списке — черновик.
  await page.goto('/dashboard/news');
  await page.getByTestId('news-search').fill(title);
  const row = page.getByTestId('news-row').filter({ hasText: title });
  await expect(row).toHaveAttribute('data-published', 'true');
  await expect(row.getByTestId('card-comments')).toHaveText('2');
  await row.getByTestId('news-menu').click();
  await page.getByTestId('news-toggle').click();
  await expect(row).toHaveAttribute('data-published', 'false');
  await guest.goto(href!);
  await expect(guest.getByTestId('site-not-found')).toBeVisible();
  await expect(guest.getByTestId('site-news-article')).toHaveCount(0);
});
