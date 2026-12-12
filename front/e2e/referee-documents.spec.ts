import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';

import { E2E_GSK } from './global-setup';

/* Документы судьи — из профиля, решение — в карточке ✳ (08.12.2026, решение владельца продукта; REFEREES.md «Рейтинг
   судей» → «Меню»). Новый судья в своём профиле загружает удостоверение и подаёт его; председатель ГСК видит в
   «Рейтинге судей» «1 на проверке» и отбор «Документы», открывает карточку судьи, принимает удостоверение с
   категорией — в «Динамике рейтинга» сразу S2 = 4, в шапке — категория; судья видит решение у себя в профиле. */

test.use({ actionTimeout: 30_000 });
test.setTimeout(240_000);
const expect = baseExpect.configure({ timeout: 45_000 });

const SHOTS = 'test-results/referee-documents/';
const PASSWORD = 'E2e-Ref-2026';

async function as(browser: Browser, email: string, password: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((u) => u.pathname !== '/login');
  return { context, page };
}

async function pick(page: Page, trigger: string, option: string) {
  await page.getByTestId(trigger).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('судья подаёт удостоверение из профиля, председатель принимает в карточке — S2 в рейтинге', async ({ browser, page }) => {
  const stamp = Date.now();
  const name = `[e2e] Судья документов ${stamp}`;
  const email = `e2e-doc-${stamp}@fnt.kz`;
  const certificate = `Удостоверение № ${stamp}`;
  const signup = await page.request.post('/api/auth/signup/', {
    data: { as: 'referee', name, email, password: PASSWORD, confirm_password: PASSWORD, consent: true, region: 'Алматы' },
  });
  expect(signup.status(), await signup.text()).toBe(201);
  const { id } = (await signup.json()) as { id: string };

  // Судья: «Документы» — пункт меню и плитка своего профиля.
  const judge = await as(browser, email, PASSWORD);
  const mine = judge.page;
  await expect(mine.getByRole('button', { name: 'Документы', exact: true })).toHaveCount(1);
  await mine.goto('/referee/profile');
  // «Документы» — кнопкой справа в профиле, ведёт на свою страницу.
  await mine.getByTestId('profile-section-documents').click();
  await mine.waitForURL('**/referee/documents');
  const docs = mine.getByTestId('my-documents');
  await expect(docs.getByTestId('my-document-row')).toHaveCount(0);
  await docs.getByTestId('upload-certificate').click();
  await pick(mine, 'upload-category', 'Судья первой категории');
  await mine.getByTestId('upload-title').fill(certificate);
  await mine.getByTestId('upload-file-input').setInputFiles({ name: 'udostoverenie.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
  await mine.getByTestId('upload-save').click();
  const row = docs.getByTestId('my-document-row').filter({ hasText: certificate });
  await expect(row).toHaveAttribute('data-status', 'draft');
  await row.getByTestId('my-document-submit').click();
  await expect(row).toHaveAttribute('data-status', 'submitted');
  await docs.scrollIntoViewIfNeeded();
  await mine.screenshot({ path: SHOTS + 'judge-submitted.png' });

  // Председатель: в «Рейтинге судей» — «1 на проверке» и отбор «Документы».
  const chair = await as(browser, E2E_GSK.email, E2E_GSK.password);
  const gsk = chair.page;
  await expect(gsk.getByRole('link', { name: 'Документы', exact: true })).toHaveCount(0);
  await gsk.goto('/gsk/referee-rating');
  await gsk.getByTestId('referee-rating-search').fill(name);
  const listRow = gsk.getByTestId('referee-rating-row').filter({ hasText: name });
  await expect(listRow.getByTestId('referee-rating-pending')).toHaveText('1 на проверке');
  await expect(listRow.getByTestId('referee-rating-s2')).toHaveText('0');
  await gsk.screenshot({ path: SHOTS + 'gsk-list.png' });

  // Карточка: документ на проверке — принять с категорией выше заявленной.
  await listRow.click();
  await gsk.waitForURL((u) => u.pathname === '/gsk/referees/' + id);
  const cardRow = gsk.getByTestId('card-documents').getByTestId('document-row').filter({ hasText: certificate });
  await expect(cardRow).toHaveAttribute('data-status', 'submitted');
  await cardRow.click();
  await expect(gsk.getByTestId('review-panel')).toBeVisible();
  await pick(gsk, 'review-category', 'Судья национальной категории');
  await gsk.getByTestId('review-accept').click();
  await expect(gsk.getByTestId('review-state')).toContainText('Принят · 4');
  await gsk.getByTestId('review-panel').getByRole('button', { name: 'Закрыть' }).first().click();
  await expect(cardRow).toHaveAttribute('data-status', 'accepted');
  // Рейтинг перечитан сразу: S2 = 4, категория — в шапке.
  await expect(gsk.getByTestId('referee-rating-card-s2')).toContainText('4');
  await expect(gsk.getByTestId('member-hero')).toContainText('Судья национальной категории');
  await gsk.screenshot({ path: SHOTS + 'gsk-card.png' });

  // В листе «на проверке» больше нет, S2 — 4.
  await gsk.goto('/gsk/referee-rating');
  await gsk.getByTestId('referee-rating-search').fill(name);
  await expect(listRow.getByTestId('referee-rating-pending')).toHaveCount(0);
  await expect(listRow.getByTestId('referee-rating-s2')).toHaveText('4');

  // Судья видит решение у себя в профиле.
  await mine.reload();
  await expect(mine.getByTestId('my-documents').getByTestId('my-document-row').filter({ hasText: certificate })).toHaveAttribute('data-status', 'accepted');

  await judge.context.close();
  await chair.context.close();
});
