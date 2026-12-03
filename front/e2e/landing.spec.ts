import { expect, test } from '@playwright/test';

/* Главная сайта ✳ (30.11.2026, SITE.md): корень — лендинг федерации на живых данных платформы. Цифры и
   лидеры сверяются с публичной ручкой рейтинг-листа, а не с собой. */

type ListAnswer = { count: number; results: { user_id: string }[] };

test('корень — главная сайта: цифры и лидеры совпадают с рейтинг-листом, переходы ведут куда надо', async ({ page, request }) => {
  const all = (await (await request.get('/api/rating/?page_size=1')).json()) as ListAnswer;
  const men = (await (await request.get('/api/rating/?sex=m&page_size=8')).json()) as ListAnswer;
  const women = (await (await request.get('/api/rating/?sex=f&page_size=1')).json()) as ListAnswer;

  await page.goto('/');
  await expect(page).toHaveURL((url) => url.pathname === '/');
  await expect(page.getByTestId('stat-athletes')).toHaveText(String(all.count));
  await expect(page.getByTestId('leaders-men').getByTestId('leader-first')).toHaveAttribute('href', `/rating/${men.results[0].user_id}`);
  await expect(page.getByTestId('leaders-women').getByTestId('leader-first')).toHaveAttribute('href', `/rating/${women.results[0].user_id}`);
  // Остальные строки лидеров — в том же порядке, что в листе.
  const rows = page.getByTestId('leaders-men').getByTestId('leader-row').getByRole('link');
  await expect(rows).toHaveCount(men.results.length - 1);
  for (const [i, r] of men.results.slice(1).entries()) await expect(rows.nth(i)).toHaveAttribute('href', `/rating/${r.user_id}`);
  // Партнёры ✳ (03.12.2026) — опубликованные партнёры сайта, те же, что на странице «Партнёры» (site-federation.spec.ts
  // проверяет, что публикация и снятие доходят до обеих).
  const landingPartners = await page.getByTestId('site-partners').locator('li').count();

  await page.goto('/partners');
  expect(await page.getByTestId('partner-card').count()).toBe(landingPartners);
  await page.goto('/');
  await page.getByTestId('rating-all').click();
  await page.waitForURL((url) => url.pathname === '/rating');
  await page.goto('/');
  await page.getByTestId('site-login').click();
  await page.waitForURL((url) => url.pathname === '/login');
  await expect(page.getByLabel('Эл. почта')).toBeVisible();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('на телефоне страница не шире экрана, разделы шапки спрятаны, вход виден', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('site-hero')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Разделы', exact: true })).toBeHidden();
    await expect(page.getByTestId('site-login')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: 'test-results/landing-phone.png', fullPage: true });
  });
});
