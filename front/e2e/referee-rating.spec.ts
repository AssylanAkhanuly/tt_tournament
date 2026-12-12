import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';

import { E2E_GSK, E2E_REFEREE } from './global-setup';

/* Рейтинг судей ✳ (07.12.2026; TZ.md §7.2, REFEREES.md «Рейтинг судей»). Сквозной путь: председатель ГСК заводит
   областной турнир, ставит судью проверок главным судьёй, вносит матч вручную и завершает турнир — у судьи S1
   вырастает на 1 × 1,5 (Таблица 1: региональные 1, главный судья ×1,5). Это видно в рейтинг-листе председателя, в
   журнале начислений карточки судьи и в кабинете самого судьи: в его «Рейтинге судей» и в профиле. */

test.use({ actionTimeout: 30_000 });
test.setTimeout(180_000);
const expect = baseExpect.configure({ timeout: 45_000 });

const SHOTS = 'test-results/referee-rating/';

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

const points = (n: number) => String(n).replace('.', ',');

type Card = { s1: number; total: number; lines: { title: string; basis: string; points: number }[] };
const card = async (page: Page, id: string): Promise<Card> => (await (await page.request.get(`/api/referees/${id}/rating/`)).json()) as Card;

test('рейтинг судей: завершённый турнир даёт судье S1 — лист, журнал, кабинет судьи', async ({ browser }) => {
  const gsk = await as(browser, E2E_GSK.email, E2E_GSK.password);
  const req = gsk.page.request;
  const name = `[e2e] Рейтинг судей ${Date.now()}`;

  const created = await req.post('/api/tournaments/', { data: { name, starts_at: new Date().toISOString(), format: 'groups', group_size: 4 } });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  expect((await req.patch(`/api/tournaments/${id}/update/`, { data: { level: 'region' } })).status()).toBe(200);

  const [referee] = (await (await req.get(`/api/tournaments/${id}/candidates/?role=referee&q=${encodeURIComponent(E2E_REFEREE.email)}`)).json()) as { id: string; name: string }[];
  expect(referee, 'судья проверок среди кандидатов').toBeTruthy();
  expect((await req.post(`/api/tournaments/${id}/referees/`, { data: { user_id: referee.id, position: 'chief_referee' } })).status()).toBe(201);

  const players: string[] = [];
  for (const letter of ['А', 'Б']) {
    const r = await req.post('/api/rating/athletes/', { data: { name: `${name} ${letter}`, origin: 'legacy', legacy: 30 } });
    expect(r.status(), await r.text()).toBe(201);
    const userId = ((await r.json()) as { user_id: string }).user_id;
    expect((await req.post(`/api/tournaments/${id}/participants/`, { data: { user_id: userId } })).status()).toBe(201);
    players.push(userId);
  }

  // До завершения турнир в рейтинг судьи не идёт.
  const before = await card(gsk.page, referee.id);
  expect(before.lines.some((l) => l.title === name)).toBe(false);

  expect((await req.post(`/api/tournaments/${id}/schedule/manual/`, { data: { on: true } })).status()).toBe(200);
  const match = await req.post(`/api/tournaments/${id}/schedule/manual/matches/`, { data: { a: players[0], b: players[1], score_a: 3, score_b: 1 } });
  expect(match.status(), await match.text()).toBe(200);
  const finished = await req.post(`/api/tournaments/${id}/schedule/manual/finish/`);
  expect(finished.status(), await finished.text()).toBe(200);

  const after = await card(gsk.page, referee.id);
  expect(Math.round((after.s1 - before.s1) * 100) / 100).toBe(1.5);

  // Рейтинг-лист председателя: строка судьи с новым S1.
  await gsk.page.goto('/gsk/referee-rating');
  await gsk.page.getByTestId('referee-rating-search').fill(referee.name);
  const row = gsk.page.getByTestId('referee-rating-row').filter({ hasText: referee.name });
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('referee-rating-s1')).toHaveText(points(after.s1));
  await expect(row.getByTestId('referee-rating-total')).toHaveText(points(after.total));
  await gsk.page.screenshot({ path: SHOTS + 'gsk-list.png' });

  // Карточка: строка журнала — турнир, как посчитано, балл.
  await row.click();
  await gsk.page.waitForURL((u) => u.pathname === `/gsk/referees/${referee.id}`);
  const panel = gsk.page.getByTestId('referee-rating-card');
  await expect(panel.getByTestId('referee-rating-card-s1')).toContainText(points(after.s1));
  await expect(gsk.page.getByTestId('kpi-rating')).toContainText(points(after.total));
  const line = gsk.page.getByTestId('referee-rating-journal').getByTestId('rating-line').filter({ hasText: name });
  await expect(line).toHaveAttribute('data-component', 'S1');
  await expect(line.getByTestId('rating-line-basis')).toHaveText('Региональные · главный судья ×1,5');
  await expect(line.getByTestId('rating-line-points')).toHaveText('1,5');
  await panel.scrollIntoViewIfNeeded();
  await gsk.page.screenshot({ path: SHOTS + 'gsk-card.png' });

  // Кабинет судьи: рейтинг-лист открыт ему, свой рейтинг — в профиле.
  const ref = await as(browser, E2E_REFEREE.email, E2E_REFEREE.password);
  await ref.page.goto('/referee/rating');
  const own = ref.page.getByTestId('referee-rating-row').filter({ hasText: referee.name });
  await expect(own.getByTestId('referee-rating-s1')).toHaveText(points(after.s1));
  await ref.page.goto('/referee/profile');
  await ref.page.getByTestId('profile-section-journal').click();
  await ref.page.waitForURL('**/referee/journal');
  const mine = ref.page.getByTestId('referee-rating-journal');
  await expect(mine.getByTestId('rating-line').filter({ hasText: name }).getByTestId('rating-line-points')).toHaveText('1,5');
  await mine.scrollIntoViewIfNeeded();
  await ref.page.screenshot({ path: SHOTS + 'referee-profile.png' });

  await ref.context.close();
  await gsk.context.close();
});
