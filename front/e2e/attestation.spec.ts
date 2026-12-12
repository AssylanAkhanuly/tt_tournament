import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';

import { E2E_ADMIN } from './global-setup';

/* Аттестация судей ✳ (08.12.2026; REFEREES.md «Аттестация», flows/00j Э0.14). Администратор федерации заводит тему
   и вопрос окнами «Вопросов»; новый судья сдаёт тест (верные ответы проверка знает из базы администратора) — «Сдан»,
   допуск «Действует», разбор; второй судья бросает начатый тест — попытка сгорела; администратор добавляет ему
   попытку в «Результатах». */

test.use({ actionTimeout: 30_000 });
test.setTimeout(300_000);
const expect = baseExpect.configure({ timeout: 45_000 });

const SHOTS = 'test-results/attestation/';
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

async function newReferee(page: Page, label: string) {
  const stamp = Date.now();
  const name = `[e2e] ${label} ${stamp}`;
  const email = `e2e-att-${label.length}-${stamp}@fnt.kz`;
  const r = await page.request.post('/api/auth/signup/', { data: { as: 'referee', name, email, password: PASSWORD, confirm_password: PASSWORD, consent: true, region: 'Алматы' } });
  expect(r.status(), await r.text()).toBe(201);
  return { name, email };
}

type Q = { id: string; text: string; options: string[]; correct: number };

test('администратор ведёт базу; судья сдаёт тест; брошенный тест сгорает; администратор добавляет попытку', async ({ browser, page }) => {
  const stamp = Date.now();
  const topic = `[e2e] Тема ${stamp}`;
  const question = `Сколько партий в матче до трёх побед, если счёт 3:0? (${stamp})`;

  // ── Администратор: тема и вопрос окнами ──────────────────────────────────
  const admin = await as(browser, E2E_ADMIN.email, E2E_ADMIN.password);
  const a = admin.page;
  await a.goto('/dashboard/attestation?view=bank');
  await a.getByTestId('attestation-topic-add').click();
  await a.getByTestId('attestation-topic-title').fill(topic);
  await a.getByTestId('attestation-topic-quota').fill('1');
  await a.getByTestId('attestation-topic-save').click();
  const topicRow = a.getByTestId('attestation-topic').filter({ hasText: topic });
  await expect(topicRow.getByTestId('attestation-topic-counts')).toHaveText('1 в тесте · 0 в базе');
  await topicRow.getByRole('button', { name: topic }).click();

  await a.getByTestId('attestation-question-add').click();
  await expect(a.getByTestId('attestation-question-save')).toBeDisabled();
  await a.getByTestId('attestation-question-text').fill(question);
  for (const [k, v] of ['3', '4', '5', '2'].entries()) await a.getByTestId('attestation-question-option-' + k).fill(v);
  await a.getByTestId('attestation-question-correct-0').click();
  await a.getByTestId('attestation-question-explanation').fill('Правила ITTF, п. 2.12');
  // Картинки: к вопросу и к варианту А — загружаются сразу, в окне видны миниатюрами.
  await a.getByTestId('attestation-question-image-input').setInputFiles('public/icon-192.png');
  await expect(a.getByTestId('attestation-question-image-thumb')).toBeVisible();
  await a.getByTestId('attestation-question-option-image-0-input').setInputFiles('public/icon-192.png');
  await expect(a.getByTestId('attestation-question-option-image-0-thumb')).toBeVisible();
  await a.screenshot({ path: SHOTS + 'admin-question.png' });
  await a.getByTestId('attestation-question-save').click();
  await expect(a.getByTestId('attestation-question-row').filter({ hasText: question })).toHaveCount(1);
  await expect(topicRow.getByTestId('attestation-topic-counts')).toHaveText('1 в тесте · 1 в базе');

  // Ключ ответов — из базы администратора; порог не выше числа вопросов (иначе сдать нельзя).
  const bank = (await (await a.request.get('/api/attestation/admin/')).json()) as { settings: { passScore: number }; topics: { id: string }[]; total: number };
  const key = new Map<string, number>();
  for (const t of bank.topics) for (const q of (await (await a.request.get(`/api/attestation/questions/?topic=${t.id}`)).json()) as Q[]) key.set(q.text, q.correct);
  const passBefore = bank.settings.passScore;
  if (passBefore > bank.total) expect((await a.request.patch('/api/attestation/settings/', { data: { passScore: bank.total } })).status()).toBe(200);

  try {
    // ── Судья: тест целиком, все ответы верные ─────────────────────────────
    const one = await newReferee(page, 'Аттестуемый');
    const judge = await as(browser, one.email, PASSWORD);
    const j = judge.page;
    await j.goto('/referee/attestation');
    await expect(j.getByTestId('attestation-state')).toHaveAttribute('data-state', 'none');
    await expect(j.getByTestId('attestation-topics')).toContainText(topic);
    await j.getByTestId('attestation-start').click();
    await j.waitForURL('**/referee/attestation/test');
    await j.getByTestId('attestation-start-ok').click();
    const exam = j.getByTestId('attestation-exam');
    await expect(exam).toBeVisible();
    await expect(j.getByTestId('exam-timer')).toHaveText(/^\d\d:\d\d$/);
    const total = await exam.getByTestId('exam-nav').getByRole('button').count();
    for (let i = 0; i < total; i++) {
      await exam.getByRole('button', { name: `Вопрос ${i + 1}`, exact: true }).click();
      const text = (await exam.getByTestId('quiz-question-text').textContent())!.trim();
      expect(key.has(text), 'вопрос есть в базе: ' + text).toBe(true);
      if (text === question) {
        // Вопрос с картинками: картинка под текстом, варианты — плитками.
        await expect(j.getByTestId('exam-question-image')).toBeVisible();
        await expect(exam.locator('[data-layout="tiles"]')).toHaveCount(1);
        await j.screenshot({ path: SHOTS + 'exam-tiles.png' });
      } else await expect(exam.locator('[data-layout="rows"]')).toHaveCount(1);
      await exam.getByTestId('quiz-option-' + key.get(text)).click();
      await expect(exam.getByTestId('quiz-option-' + key.get(text))).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(j.getByTestId('exam-answered')).toHaveText(`${total}/${total}`);
    await expect(exam.getByRole('button', { name: `Вопрос ${total}`, exact: true })).toHaveAttribute('data-answered', 'yes');
    await j.screenshot({ path: SHOTS + 'exam.png' });
    await j.getByTestId('exam-finish').click();
    await j.getByTestId('exam-finish-ok').click();
    await j.waitForURL('**/referee/attestation/result');
    const result = j.getByTestId('attestation-result');
    await expect(result).toHaveAttribute('data-status', 'passed');
    await expect(result.getByTestId('quiz-result-right')).toHaveText(String(total));
    await expect(j.getByTestId('attestation-state')).toHaveAttribute('data-state', 'valid');
    // Разбор — в раскладке теста: все номера зелёные (ответы верные), под вариантами — пояснение в рамке.
    await expect(j.getByTestId('review-nav').getByRole('button')).toHaveCount(total);
    await expect(j.locator('[data-testid="review-nav"] [data-right="no"]')).toHaveCount(0);
    await expect(j.getByTestId('attestation-review-item')).toHaveAttribute('data-right', 'yes');
    await expect(j.getByTestId('review-explanation')).toBeVisible();
    await expect(j.locator('[data-testid="attestation-review-item"] [data-mark="right"]')).toHaveCount(1);
    await j.screenshot({ path: SHOTS + 'result.png' });

    // Аттестация — и разделом меню, и карточкой сбоку своего профиля: срок «действует», попыток 2, кнопка ведёт к тесту.
    await j.goto('/referee/profile');
    const tile = j.getByTestId('profile-attestation');
    await expect(tile).toHaveAttribute('data-status', 'valid');
    await expect(tile.getByTestId('profile-attestation-attempts')).toHaveText('2');
    await expect(j.getByRole('button', { name: 'Аттестация', exact: true })).toHaveCount(1);
    await j.screenshot({ path: SHOTS + 'profile-card.png' });
    await tile.click();
    await j.waitForURL('**/referee/attestation');
    await expect(j.getByTestId('attestation-state')).toHaveAttribute('data-state', 'valid');

    // ── Второй судья: начал и ушёл со страницы — попытка сгорела ───────────
    const two = await newReferee(page, 'Сбежавший');
    const quitter = await as(browser, two.email, PASSWORD);
    const q2 = quitter.page;
    await q2.goto('/referee/attestation');
    await expect(q2.getByTestId('attestation-attempts')).toContainText('2');
    // Ушёл со страницы посреди теста — попытка сгорает.
    await expect(q2.getByTestId('attestation-attempts')).toHaveText('2');
    await q2.getByTestId('attestation-start').click();
    await q2.getByTestId('attestation-start-ok').click();
    await expect(q2.getByTestId('attestation-exam')).toBeVisible();
    q2.on('dialog', (d) => void d.accept());
    await q2.reload();
    await q2.goto('/referee/attestation');
    await expect(q2.getByTestId('attestation-attempt')).toHaveCount(1);
    await expect(q2.getByTestId('attestation-attempt').first()).toHaveAttribute('data-status', 'lost');
    await expect(q2.getByTestId('attestation-attempts')).toHaveText('1');

    // ── Администратор: «Результаты» → «+ Попытка» ──────────────────────────
    await a.goto('/dashboard/attestation');
    await a.getByTestId('attestation-results-search').fill(two.name);
    const row = a.getByTestId('attestation-result-row').filter({ hasText: two.name });
    await expect(row.getByTestId('attestation-row-left')).toHaveText('1');
    await row.getByTestId('attestation-grant-open').click();
    await a.getByTestId('attestation-grant-note').fill('Обрыв связи в зале');
    await a.getByTestId('attestation-grant-save').click();
    await expect(row.getByTestId('attestation-row-left')).toHaveText('2');
    await a.screenshot({ path: SHOTS + 'admin-results.png' });

    await judge.context.close();
    await quitter.context.close();
  } finally {
    if (passBefore > bank.total) await a.request.patch('/api/attestation/settings/', { data: { passScore: passBefore } });
    const mine = ((await (await a.request.get('/api/attestation/admin/')).json()) as { topics: { id: string; title: string }[] }).topics.find((t) => t.title === topic);
    if (mine) await a.request.delete(`/api/attestation/topics/${mine.id}/`);
    await admin.context.close();
  }
});
