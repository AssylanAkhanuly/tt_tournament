import { expect, test } from '@playwright/test';

/* Главная сайта ✳ (30.11.2026, SITE.md; ✳ 21.12.2026 — новый вид): корень — лендинг федерации на живых данных платформы.
   Лидеры сверяются с публичной ручкой рейтинг-листа, а не с собой. */

type ListAnswer = { count: number; results: { user_id: string }[] };

test('корень — главная сайта: карусель, блоки, лидеры совпадают с рейтинг-листом, переходы ведут куда надо', async ({ page, request }) => {
  const men = (await (await request.get('/api/rating/?sex=m&page_size=5')).json()) as ListAnswer;
  const women = (await (await request.get('/api/rating/?sex=f&page_size=5')).json()) as ListAnswer;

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
  // Рейтинг: слева мужчины, справа женщины, порядок — по листу.
  const fives = page.getByTestId('preview-five');
  for (const [k, list] of [men, women].entries())
    for (const [i, r] of list.results.entries()) await expect(fives.nth(k).getByRole('link').nth(i)).toHaveAttribute('href', `/rating/${r.user_id}`);

  await page.getByTestId('preview-rating').getByRole('link', { name: 'Весь рейтинг' }).click();
  await page.waitForURL((url) => url.pathname === '/rating');
  await page.goto('/');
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

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('на телефоне страница не шире экрана, все разделы — в меню, вход — в шапке', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('preview-news')).toBeAttached();
    await page.getByTestId('site-menu').click();
    const menu = page.getByRole('dialog', { name: 'Разделы сайта' });
    await expect(menu.getByRole('link')).toHaveText([
      'Главная',
      'История / О нас', 'Руководство', 'Документы', 'Контактная информация',
      'Статьи', 'Обзоры и видео', 'Фотогалерея',
      'Календарь соревнований', 'Главные республиканские турниры', 'Открытые республиканские турниры', 'Евразийская лига настольного тенниса',
      'Национальная команда', 'Пара-национальная команда', 'Сурдо-национальная команда',
      'Игроки', 'Судьи',
    ]);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('site-login')).toHaveAttribute('href', '/login');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: 'test-results/landing-phone.png', fullPage: true });
  });
});
