import { expect as baseExpect, test, type Browser, type Locator, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_GSK } from './global-setup';

/* Реестр судей и документы на проверке ✳ (30.11.2026; REFEREES.md, flows/05 Э5.5, Э5.6, Э5.12, flows/00j
   Э0.8, Э0.11). Сквозной путь двумя людьми: новый судья (заводит себя сам, региона «Алматы») добавляет
   удостоверение и семинар, подаёт; председатель ГСК находит его в реестре («ждёт подтверждения»), принимает
   удостоверение с категорией и отклоняет семинар с причиной; судья видит решения; в реестре у него категория,
   карточка показывает документы; журнал администратора хранит оба решения. */

test.use({ actionTimeout: 30_000 });
/* Dev-сервер собирает страницы и ручки при первом обращении — ожидания длиннее обычных. */
const expect = baseExpect.configure({ timeout: 45_000 });

const SHOTS = 'test-results/referee-registry/';
const PASSWORD = 'E2e-Ref-2026';

async function signIn(page: Page, email: string, password: string, home: string) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((u) => u.pathname === home);
}

async function as(browser: Browser, email: string, password: string, home: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, email, password, home);
  return { context, page };
}

async function pick(page: Page, trigger: string, option: string) {
  await page.getByTestId(trigger).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function closePanel(page: Page) {
  await page.getByTestId('review-panel').getByRole('button', { name: 'Закрыть' }).first().click();
  await expect(page.getByTestId('review-panel')).toHaveCount(0);
}

/** «Подать» — повторяет щелчок, пока строка не стала поданной: после добавления таблица перечитывается, и первый щелчок может прийтись на старую строку. */
async function submitRow(row: Locator) {
  await baseExpect(async () => {
    if ((await row.getAttribute('data-status')) === 'draft') await row.getByTestId('my-document-submit').click();
    await baseExpect(row).toHaveAttribute('data-status', 'submitted', { timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
}

async function addDocument(page: Page, fields: { kind: string; category?: string; title: string; file: string }) {
  await page.getByTestId('upload-open').click();
  await pick(page, 'upload-kind', fields.kind);
  if (fields.category) await pick(page, 'upload-category', fields.category);
  await page.getByTestId('upload-title').fill(fields.title);
  await page.getByTestId('upload-file-input').setInputFiles({ name: fields.file, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
  await page.getByTestId('upload-save').click();
  await expect(page.getByTestId('my-document-row').filter({ hasText: fields.title })).toBeVisible();
}

test('судья подаёт документы, председатель решает, в реестре появляется категория', async ({ browser, page }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const name = `[e2e] Судья реестра ${stamp}`;
  const email = `e2e-reg-${stamp}@fnt.kz`;
  const certificate = `Удостоверение № ${stamp}`;
  const seminar = `Семинар ${stamp}`;

  const signup = await page.request.post('/api/auth/signup/', {
    data: { as: 'referee', name, email, password: PASSWORD, confirm_password: PASSWORD, consent: true, region: 'Алматы' },
  });
  expect(signup.status(), await signup.text()).toBe(201);
  const { id } = (await signup.json()) as { id: string };

  // Судья: строка реестра без категории, два документа черновиками, подача.
  const judge = await as(browser, email, PASSWORD, '/referee');
  const mine = judge.page;
  await mine.goto('/referee/documents');
  await expect(mine.getByTestId('registry-card-category')).toContainText('ждёт подтверждения');
  await expect(mine.getByTestId('registry-card-region')).toContainText('Алматы');
  await expect(mine.getByTestId('my-document-row')).toHaveCount(0);

  await mine.getByTestId('upload-certificate').click();
  await mine.getByTestId('upload-save').click({ trial: true }).catch(() => undefined);
  await pick(mine, 'upload-category', 'Судья первой категории');
  await mine.getByTestId('upload-title').fill(certificate);
  await mine.getByTestId('upload-file-input').setInputFiles({ name: 'udostoverenie.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
  await mine.screenshot({ path: SHOTS + 'judge-upload.png' });
  await mine.getByTestId('upload-save').click();
  const certRow = mine.getByTestId('my-document-row').filter({ hasText: certificate });
  await expect(certRow).toHaveAttribute('data-status', 'draft');
  await expect(mine.getByTestId('upload-certificate')).toHaveCount(0);

  await addDocument(mine, { kind: 'Офлайн-семинар или курс Федерации', title: seminar, file: 'sertifikat.pdf' });
  const semRow = mine.getByTestId('my-document-row').filter({ hasText: seminar });
  for (const row of [semRow, certRow]) await submitRow(row);
  await expect(certRow.getByTestId('my-document-delete')).toHaveCount(0);
  await mine.screenshot({ path: SHOTS + 'judge-submitted.png' });

  // Председатель: реестр — судья без категории, с двумя документами на проверке.
  const chair = await as(browser, E2E_GSK.email, E2E_GSK.password, '/gsk');
  const gsk = chair.page;
  await gsk.goto('/gsk/referees');
  await gsk.getByTestId('registry-search').fill(name);
  const regRow = gsk.getByTestId('registry-row').filter({ hasText: name });
  await expect(regRow).toHaveCount(1);
  await expect(regRow.getByTestId('registry-category')).toContainText('ждёт подтверждения');
  await expect(regRow.getByTestId('registry-pending')).toContainText('2');
  await gsk.screenshot({ path: SHOTS + 'registry.png' });

  // Отбор по региону и «Ждут подтверждения».
  await gsk.getByTestId('registry-search').fill('');
  await expect(gsk.getByTestId('registry-row').nth(1)).toBeVisible();
  await gsk.getByTestId('filters-open').click();
  await gsk.screenshot({ path: SHOTS + 'filters-menu.png' });
  await gsk.getByRole('menuitem', { name: /^Регион/ }).click();
  await gsk.getByRole('menuitemradio', { name: 'Алматы', exact: true }).or(gsk.getByRole('menuitem', { name: 'Алматы', exact: true })).click();
  await expect(gsk.getByTestId('registry-row').filter({ hasText: name })).toHaveCount(1);
  const regions = await gsk.getByTestId('registry-row').evaluateAll((rows) => rows.map((r) => r.querySelectorAll('td')[1]?.textContent?.trim()));
  expect(regions.length).toBeGreaterThan(0);
  expect(new Set(regions)).toEqual(new Set(['Алматы']));
  await gsk.keyboard.press('Escape');

  // Документы на проверке: удостоверение — принять с категорией; семинар — отклонить с причиной.
  await gsk.goto('/gsk/documents');
  await gsk.getByTestId('documents-search').fill(stamp.toString());
  const certQueue = gsk.getByTestId('document-row').filter({ hasText: certificate });
  const semQueue = gsk.getByTestId('document-row').filter({ hasText: seminar });
  await expect(certQueue).toHaveAttribute('data-referee', name);
  await expect(semQueue).toHaveCount(1);

  await certQueue.click();
  await expect(gsk.getByTestId('review-panel')).toBeVisible();
  await expect(gsk.getByTestId('review-category-points')).toContainText('2');
  await pick(gsk, 'review-category', 'Судья национальной категории');
  await expect(gsk.getByTestId('review-category-points')).toContainText('4');
  await gsk.screenshot({ path: SHOTS + 'review-certificate.png' });
  await gsk.getByTestId('review-accept').click();
  await expect(gsk.getByTestId('review-state')).toContainText('Принят · 4');
  await closePanel(gsk);
  await expect(certQueue).toHaveAttribute('data-status', 'accepted');

  await semQueue.click();
  await expect(gsk.getByTestId('review-points')).toHaveValue('3');
  await gsk.getByTestId('review-reject').click();
  await expect(gsk.getByTestId('review-reject-confirm')).toBeDisabled();
  await gsk.getByTestId('review-reason-input').fill('Скан нечитаем');
  await gsk.getByTestId('review-reject-confirm').click();
  await expect(gsk.getByTestId('review-reason')).toHaveText('Скан нечитаем');
  await gsk.screenshot({ path: SHOTS + 'review-rejected.png' });
  await closePanel(gsk);
  await expect(semQueue).toHaveAttribute('data-status', 'rejected');

  // Реестр после решения: категория есть, документов на проверке нет; строка ведёт в карточку.
  await gsk.goto('/gsk/referees');
  await gsk.getByTestId('registry-search').fill(name);
  await expect(regRow.getByTestId('registry-category')).toHaveText('Судья национальной категории');
  await expect(regRow.getByTestId('registry-pending')).toHaveCount(0);
  await regRow.click();
  await gsk.waitForURL((u) => u.pathname === '/gsk/referees/' + id);
  // Категория — над именем в шапке профиля (блока «В реестре судей» нет ✳ 08.12.2026); документы — внизу карточки.
  await expect(gsk.getByTestId('referee-profile')).toBeVisible();
  await expect(gsk.getByTestId('member-hero')).toContainText('Судья национальной категории');
  const cardDocs = gsk.getByTestId('card-documents');
  await expect(cardDocs.getByTestId('document-row')).toHaveCount(2);
  await expect(cardDocs.getByTestId('document-row').filter({ hasText: certificate })).toHaveAttribute('data-status', 'accepted');
  await gsk.screenshot({ path: SHOTS + 'card.png' });

  // Судья видит решения: баллы у принятого, причину у отклонённого.
  await mine.reload();
  await expect(mine.getByTestId('registry-card-category')).toContainText('Судья национальной категории');
  await expect(mine.getByTestId('my-document-row').filter({ hasText: certificate }).getByTestId('document-status')).toContainText('Принят · 4');
  await expect(mine.getByTestId('my-document-row').filter({ hasText: seminar }).getByTestId('my-document-reason')).toHaveText('Скан нечитаем');
  await mine.screenshot({ path: SHOTS + 'judge-decided.png' });

  // Решённый документ не решается повторно; судья не читает реестр и чужие файлы.
  const again = await gsk.request.post(`/api/referees/documents/${(await (await gsk.request.get('/api/referees/documents/')).json()).find((d: { title: string }) => d.title === seminar).id}/decide/`, { data: { decision: 'accept' } });
  expect(again.status()).toBe(400);
  expect((await mine.request.get('/api/referees/')).status()).toBe(403);

  // Журнал: оба решения под ролью председателя.
  const admin = await as(browser, E2E_ADMIN.email, E2E_ADMIN.password, '/dashboard');
  const journal = await admin.page.request.get('/api/audit/?q=' + encodeURIComponent(name));
  const text = JSON.stringify(await journal.json());
  expect(text).toContain('Принял документ судьи');
  expect(text).toContain('Отклонил документ судьи');

  // Телефон: реестр и очередь.
  await gsk.setViewportSize({ width: 390, height: 844 });
  await gsk.goto('/gsk/referees');
  await gsk.getByTestId('registry-search').fill(name);
  await expect(regRow).toBeVisible();
  await gsk.screenshot({ path: SHOTS + 'registry-phone.png' });
  await gsk.goto('/gsk/documents');
  await expect(gsk.getByTestId('documents')).toBeVisible();
  await gsk.screenshot({ path: SHOTS + 'documents-phone.png' });
  await mine.setViewportSize({ width: 390, height: 844 });
  await mine.reload();
  await expect(mine.getByTestId('my-documents')).toBeVisible();
  await mine.screenshot({ path: SHOTS + 'judge-phone.png' });
  await Promise.all([judge.context.close(), chair.context.close(), admin.context.close()]);
});
