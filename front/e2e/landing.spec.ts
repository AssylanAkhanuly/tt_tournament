import { expect, test } from '@playwright/test';

/* Главная сайта ✳ (30.11.2026, SITE.md; ✳ 10.12.2026 — раскладка «Shot News»): корень — лендинг федерации на живых
   данных платформы. Лидеры сверяются с публичной ручкой рейтинг-листа, а не с собой. */

type ListAnswer = { count: number; results: { user_id: string }[] };

test('корень — главная сайта: лидеры совпадают с рейтинг-листом, переходы ведут куда надо', async ({ page, request }) => {
  const men = (await (await request.get('/api/rating/?sex=m&page_size=9')).json()) as ListAnswer;
  const women = (await (await request.get('/api/rating/?sex=f&page_size=1')).json()) as ListAnswer;

  await page.goto('/');
  await expect(page).toHaveURL((url) => url.pathname === '/');
  // Первый экран — новости по образцу «Shot News» ✳ 10.12.2026: крупная и три строками.
  await expect(page.getByTestId('news-lead-story')).toBeVisible();
  await expect(page.getByTestId('news-lead-item')).toHaveCount(3);
  // «Рейтинг»: строки мужчин — в том же порядке, что в листе; вкладка «Женщины» — первая из листа женщин.
  const leaders = page.getByTestId('site-leaders');
  const rows = leaders.getByTestId('leader-row').getByRole('link');
  await expect(rows).toHaveCount(men.results.length);
  for (const [i, r] of men.results.entries()) await expect(rows.nth(i)).toHaveAttribute('href', `/rating/${r.user_id}`);
  await leaders.getByTestId('leaders-women').click();
  await expect(rows.first()).toHaveAttribute('href', `/rating/${women.results[0].user_id}`);

  await leaders.getByTestId('leaders-all').click();
  await page.waitForURL((url) => url.pathname === '/rating');
  await page.goto('/');
  await page.getByTestId('site-login').click();
  await page.waitForURL((url) => url.pathname === '/login');
  await expect(page.getByLabel('Эл. почта')).toBeVisible();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('на телефоне страница не шире экрана, разделы шапки спрятаны, вход — в меню', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('news-lead')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Разделы', exact: true })).toBeHidden();
    // ✳ 10.12.2026: в шапке телефона нет поиска и «Войти» — вход внутри меню.
    await expect(page.getByTestId('site-login')).toBeHidden();
    await expect(page.getByTestId('site-search-link')).toHaveCount(0);
    await page.getByTestId('site-menu-toggle').click();
    await expect(page.getByTestId('site-menu-login')).toHaveAttribute('href', '/login');
    await page.getByTestId('site-menu-toggle').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: 'test-results/landing-phone.png', fullPage: true });
  });
});
