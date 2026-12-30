import { expect, test } from '@playwright/test';

/* Главная сайта ✳ (30.11.2026, SITE.md; ✳ 21.12.2026 — новый вид): корень — лендинг федерации на живых данных платформы. */

test('корень — главная сайта: карусель, блоки по структуре сайта, переходы ведут куда надо', async ({ page }) => {
  // Слайды не листаются сами — их листает проверка.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page).toHaveURL((url) => url.pathname === '/');
  const hero = page.getByTestId('preview-hero');
  await expect(hero.getByRole('heading', { level: 1 }).first()).toContainText('настольного тенниса');
  await expect(page.getByTestId('site-header')).toBeVisible();
  // Каждый показанный слайд стоит посередине экрана, и снимок у него загружен.
  const active = hero.locator('.swiper-slide-active');
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const id = (await active.getAttribute('data-slide'))!;
    seen.add(id);
    await expect.poll(() => active.evaluate((e) => Math.abs(e.getBoundingClientRect().x + e.getBoundingClientRect().width / 2 - document.documentElement.clientWidth / 2))).toBeLessThan(2);
    await expect.poll(() => active.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press('ArrowRight');
    await expect(active).not.toHaveAttribute('data-slide', id);
  }
  expect(seen.size).toBeGreaterThan(1);

  // Новости — каждая ведёт на свою новость.
  await expect(page.getByTestId('preview-lead')).toHaveAttribute('href', /^\/news\/.+/);
  // Рейтинга и сборной на главной нет ✳ 27.12.2026 (структура сайта федерации) — ни блоком, ни слайдом.
  for (const id of ['preview-rating', 'preview-team']) await expect(page.getByTestId(id)).toHaveCount(0);
  for (const id of ['teams', 'rating']) expect(seen.has(id)).toBe(false);
  await page.getByTestId('site-login').click();
  await page.waitForURL((url) => url.pathname === '/login');
  await expect(page.getByLabel('Эл. почта')).toBeVisible();
});

test('галерея главной едет за мышью и открывает альбом из середины', async ({ page }) => {
  await page.goto('/');
  const wall = page.getByTestId('preview-albums');
  await wall.scrollIntoViewIfNeeded();
  const middle = () => page.locator('[data-testid="preview-album"][data-offset="0"]').getAttribute('href');
  const before = await middle();
  const box = (await wall.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 220, y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(middle).not.toBe(before);
  expect(new URL(page.url()).pathname).toBe('/');
});

test('«Соревнования › Календарь соревнований ›» открывает календарь команды', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-testid="site-section-menu"][data-section="Соревнования"]').click();
  await page.getByTestId('site-section-link').filter({ hasText: 'Календарь соревнований' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByTestId('division-tab')).toHaveText(['Настольный теннис', 'Паранастольный теннис', 'Сурдонастольный теннис']);
  await page.locator('[data-testid="division-tab"][data-division="para"]').click();
  await expect(page).toHaveURL(/\/calendar\?division=para$/);
  await expect(page.locator('[data-testid="division-tab"][aria-current="page"]')).toHaveText('Паранастольный теннис');
});

test('знак в шапке ведёт на главную, шапка остаётся при прокрутке', async ({ page }) => {
  for (const url of ['/teams', '/login']) {
    await page.goto(url);
    await page.getByTestId('site-home').click();
    await expect(page).toHaveURL(/:\d+\/$|[^/]\/$/);
    await expect(page.getByTestId('preview-news')).toBeAttached();
  }
  await page.goto('/contacts');
  await page.mouse.wheel(0, 900);
  await page.getByTestId('site-home').click();
  await expect(page.getByTestId('preview-news')).toBeAttached();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('на телефоне страница не шире экрана, все разделы — в меню, вход — в шапке', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('preview-news')).toBeAttached();
    await page.getByTestId('site-menu').click();
    const menu = page.getByRole('dialog', { name: 'Разделы сайта' });
    // Разделы — строками, подпункты — под своим разделом.
    await expect(menu.getByTestId('site-menu-section')).toHaveText(['Федерация', 'Новости', 'Соревнования', 'Спортсмены', 'Рейтинг']);
    await expect(menu.getByRole('link', { name: 'Документы' })).toBeHidden();
    await menu.getByTestId('site-menu-section').first().click();
    await expect(menu.getByRole('link', { name: 'Документы' })).toBeVisible();
    await expect(menu.locator('nav a')).toHaveText([
      'История / О нас', 'Руководство', 'Документы', 'Контактная информация',
      'Статьи', 'Обзоры и видео', 'Фотогалерея',
      'Календарь соревнований', 'Евразийская лига настольного тенниса',
      'Настольный теннис', 'Паранастольный теннис', 'Сурдонастольный теннис',
      'Игроки', 'Судьи',
    ]);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('site-login')).toHaveAttribute('href', '/login');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: 'test-results/landing-phone.png', fullPage: true });
  });
});
