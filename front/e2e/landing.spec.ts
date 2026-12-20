import { expect, test } from '@playwright/test';

/* Главная сайта ✳ (30.11.2026, SITE.md; ✳ 16.12.2026 — копия toulousefc.com): корень — лендинг федерации на живых
   данных платформы. Лидеры сверяются с публичной ручкой рейтинг-листа, а не с собой. */

type ListAnswer = { count: number; results: { user_id: string }[] };

test('корень — главная сайта: первый экран, блоки образца, лидеры совпадают с рейтинг-листом, переходы ведут куда надо', async ({ page, request }) => {
  const men = (await (await request.get('/api/rating/?sex=m&page_size=2')).json()) as ListAnswer;
  const women = (await (await request.get('/api/rating/?sex=f&page_size=1')).json()) as ListAnswer;

  await page.goto('/');
  await expect(page).toHaveURL((url) => url.pathname === '/');
  // Первый экран — карусель, первым слайдом название федерации; обычных шапки и подвала сайта нет, навигация — полоса снизу.
  await expect(page.getByTestId('landing-hero').getByRole('heading', { level: 1 })).toContainText('настольного тенниса');
  await expect(page.getByTestId('site-header')).toHaveCount(0);
  await expect(page.getByTestId('site-footer')).toHaveCount(0);
  await expect(page.getByTestId('dock-tab')).toHaveCount(4);
  await expect(page.getByTestId('landing-footer')).toBeAttached();
  // Новости — крупная и до трёх рядом, каждая ведёт на свою новость.
  const cards = page.getByTestId('landing-news-card');
  await expect(cards.first()).toHaveAttribute('href', /^\/news\/.+/);
  // «Рейтинг» в блоке сборных: первые двое мужчин и первая женщина — по листу.
  const leaders = page.getByTestId('site-leaders').getByTestId('landing-leader');
  for (const [i, r] of men.results.entries()) await expect(leaders.nth(i)).toHaveAttribute('href', `/rating/${r.user_id}`);
  if (women.results[0]) await expect(leaders.nth(men.results.length)).toHaveAttribute('href', `/rating/${women.results[0].user_id}`);

  await page.getByTestId('leaders-all').click();
  await page.waitForURL((url) => url.pathname === '/rating');
  await page.goto('/');
  // Вход — в «Ещё» плавающей полосы ✳ 20.12.2026: шапки у сайта пока нет.
  await page.getByTestId('dock-more').click();
  await page.getByTestId('dock-menu').getByRole('link', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === '/login');
  await expect(page.getByLabel('Эл. почта')).toBeVisible();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('на телефоне страница не шире экрана, все разделы и вход — в «Ещё» полосы снизу', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('landing-news')).toBeAttached();
    await page.getByTestId('dock-more').click();
    const menu = page.getByTestId('dock-menu');
    await expect(menu.getByRole('link', { name: 'Войти' })).toHaveAttribute('href', '/login');
    await expect(menu.getByRole('link', { name: 'Судьи' })).toHaveAttribute('href', '/rating/referees');
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: 'test-results/landing-phone.png', fullPage: true });
  });
});
