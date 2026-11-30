import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test, type APIRequestContext } from '@playwright/test';

import { E2E_ADMIN, E2E_REFEREE } from './global-setup';

/* Ход турнира до конца ✳ (30.11.2026; ENGINE.md «Плей-офф по итогам групп», RATING.md §5 «Итоговый
   протокол», flows/06 Э6.6–Э6.7).

   Администратор (своя API-сессия) заводит рейтинговый турнир «группы + плей-офф»: четыре спортсмена засева,
   группы по двое, сам — главный судья, учётка судьи проверок — судья стола; расписание на два стола
   отправлено. Судья стола подтверждает оба матча групп — плей-офф заводится сам: в «Расписании» полуфиналы
   строками с судьёй, в «Сетке» — настоящие фамилии. Судья стола видит полуфиналы на «Моём столе» и доводит
   сетку до финала. Главный судья: «Протокол» → «Закрыть протокол» → «Правка до …»; щелчок по финалу —
   «Исправить счёт» с основанием, правка — в протоколе. Сутки проходят (команда `settle_protocols --as-of`) —
   протокол закрыт окончательно, рейтинг пересчитан, править больше нечего. Турнир удаляется в конце. */

test.use({ actionTimeout: 15_000 });

const SHOTS = 'test-results/playoff-protocol';
const DAY = { date: '2026-11-24', start: '10:00', end: '18:00' };

type Person = { id: string; name: string };
type SMatch = { id: number; stage: string; group_name: string; status: string; referee: Person | null; player1: Person; player2: Person };

/** Команда обслуживания тем же путём, что засев проверок (`global-setup.ts`). */
function manage(...args: string[]) {
  const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  return execFileSync(process.execPath, [tsx, '--conditions=react-server', '--env-file-if-exists=.env.local', 'scripts/manage.ts', ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

const surname = (p: Person) => p.name.split(' ')[0];

async function submitAll(ref: APIRequestContext, id: string, ms: { id: number }[]) {
  for (const m of ms) {
    const r = await ref.post(`/api/tournaments/${id}/group-matches/${m.id}/scoring/`, { data: { action: 'submit', score1: 3, score2: 1 } });
    expect(r.status(), await r.text()).toBe(200);
  }
}

test('плей-офф после групп, правка с основанием, закрытие протокола и рейтинг через сутки', async ({ page, playwright }) => {
  test.setTimeout(300_000);
  await page.request.post('/api/auth/login/email/', { data: E2E_ADMIN });
  const created = await page.request.post('/api/tournaments/', {
    data: {
      name: `[e2e] Плей-офф ${Date.now()}`, starts_at: new Date(2026, 10, 24, 12).toISOString(), format: 'group_playoff',
      group_size: 2, games_to_win: 3, is_rating: true,
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const candidates = async (role: string, q = '') =>
    (await (await page.request.get(`/api/tournaments/${id}/candidates/?role=${role}&q=${encodeURIComponent(q)}`)).json()) as { id: string; email: string | null }[];
  const schedule = async () => (await (await page.request.get(`/api/tournaments/${id}/schedule/`)).json()) as { matches: SMatch[] };
  const referee = await playwright.request.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3000}` });

  try {
    for (const p of (await candidates('player')).filter((c) => !(c.email ?? '').startsWith('e2e-')).slice(0, 4)) {
      expect((await page.request.post(`/api/tournaments/${id}/participants/`, { data: { user_id: p.id } })).status()).toBe(201);
    }
    for (const [email, position] of [[E2E_ADMIN.email, 'chief_referee'], [E2E_REFEREE.email, 'referee']]) {
      const [u] = await candidates('referee', email);
      expect((await page.request.post(`/api/tournaments/${id}/referees/`, { data: { user_id: u.id, position } })).status()).toBe(201);
    }
    expect((await page.request.post(`/api/tournaments/${id}/schedule/build/`, { data: { tables: 2, match_minutes: 30, days: [DAY] } })).status()).toBe(200);
    // На согласование — и утверждает ГСК ✳ (01.12.2026): у E2E-администратора права председателя.
    expect((await page.request.post(`/api/tournaments/${id}/schedule/submit/`)).status()).toBe(200);
    expect((await page.request.post(`/api/tournaments/${id}/schedule/finalize/`)).status()).toBe(200);

    // ── Судья стола подтверждает группы — плей-офф заводится сам ─────────────
    await referee.post('/api/auth/login/email/', { data: E2E_REFEREE });
    const groups = (await schedule()).matches.filter((m) => m.stage === 'group');
    expect(groups).toHaveLength(2);
    await submitAll(referee, id, groups);
    const semis = (await schedule()).matches.filter((m) => m.stage === 'playoff');
    expect(semis.map((m) => m.group_name)).toEqual(['1/2 финала', '1/2 финала']);
    expect(semis.every((m) => m.referee !== null)).toBe(true);

    await page.goto(`/chief/tournaments/${id}/schedule`);
    const playoffRows = page.locator('[data-testid="schedule-match"][data-stage="playoff"]');
    await expect(playoffRows).toHaveCount(2);
    await expect(playoffRows.first()).toContainText('1/2 финала');
    await expect(playoffRows.first()).toContainText(surname(semis[0].player1));
    await expect(page.getByTestId('protocol-state')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/schedule-playoff.png` });

    await page.goto(`/chief/tournaments/${id}/schedule?view=bracket`);
    await expect(page.getByTestId('playoff-map')).toBeVisible();
    await expect(page.getByTestId('poster-row').filter({ hasText: surname(semis[0].player1) })).not.toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/bracket-semis.png` });

    // ── «Мой стол» судьи — полуфиналы; доводит сетку до финала ───────────────
    const mine = (await (await referee.get('/api/tournaments/my-table/')).json()) as { matches: { id: number; group: string }[] };
    expect(mine.matches.filter((m) => m.id < 0).map((m) => m.group)).toEqual(['1/2 финала', '1/2 финала']);
    await submitAll(referee, id, semis);
    const final = (await schedule()).matches.find((m) => m.group_name === 'Финал')!;
    expect(final).toBeTruthy();
    await submitAll(referee, id, [final]);

    // ── Главный судья закрывает протокол ─────────────────────────────────────
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await expect(page.getByTestId('protocol-state')).toHaveAttribute('data-state', 'played');
    await page.getByTestId('protocol-open').click();
    const drawer = page.getByTestId('protocol-drawer');
    await expect(drawer.getByTestId('protocol-state-row')).toContainText('Сыгран');
    await drawer.getByTestId('protocol-close').click();
    await page.getByTestId('protocol-close-ok').click();
    await expect(drawer).toHaveAttribute('data-state', 'closed');
    await expect(drawer.getByTestId('protocol-until')).toBeVisible();
    await expect(drawer.getByTestId('protocol-close')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/protocol-closed.png`, animations: 'disabled' });
    await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByTestId('protocol-state')).toContainText('Правка до');

    // ── «Исправить счёт» у финала: основание обязательно, правка — в протоколе ─
    await page.locator(`[data-testid="schedule-match"][data-id="${final.id}"]`).click();
    const dialog = page.getByTestId('correct-dialog');
    await expect(dialog.getByTestId('correct-match')).toContainText('Финал');
    await dialog.getByTestId('correct-score1').fill('1');
    await dialog.getByTestId('correct-score1').press('Tab');
    await dialog.getByTestId('correct-score2').fill('3');
    await dialog.getByTestId('correct-score2').press('Tab');
    await expect(dialog.getByTestId('correct-save')).toBeDisabled();
    await dialog.getByTestId('correct-reason').fill('Перепутали стороны в протоколе стола');
    await page.screenshot({ path: `${SHOTS}/correct-dialog.png`, animations: 'disabled' });
    await dialog.getByTestId('correct-save').click();
    await expect(page.getByTestId('correct-dialog')).toHaveCount(0);
    const fixed = (await schedule()).matches.find((m) => m.group_name === 'Финал')! as SMatch & { score1: number; score2: number; winner: string };
    expect([fixed.score1, fixed.score2, fixed.winner]).toEqual([1, 3, final.player2.id]);
    await page.getByTestId('protocol-open').click();
    await expect(drawer.getByTestId('protocol-correction')).toHaveCount(1);
    await expect(drawer.getByTestId('protocol-correction')).toContainText('Финал · М1');
    await expect(drawer.getByTestId('protocol-correction-reason')).toHaveText('Перепутали стороны в протоколе стола');
    await page.screenshot({ path: `${SHOTS}/protocol-correction.png`, animations: 'disabled' });
    await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(drawer).toHaveCount(0);

    // «Столы»: правка у главного судьи и там.
    await page.goto(`/chief/tournaments/${id}/tables`);
    await expect(page.getByTestId('tables-correct').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/tables.png` });

    // ── Сутки прошли: турнир завершён, рейтинг пересчитан, правки нет ────────
    const out = manage('settle_protocols', '--as-of', new Date(Date.now() + 25 * 3600_000).toISOString());
    expect(out).toContain('Завершено турниров: 1');
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await expect(page.getByTestId('protocol-state')).toHaveAttribute('data-state', 'final');
    await page.getByTestId('protocol-open').click();
    await expect(drawer.getByTestId('protocol-state-row')).toContainText('Закрыт окончательно');
    await expect(drawer.getByTestId('protocol-rating-row')).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/protocol-final.png`, animations: 'disabled' });
    await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await page.locator(`[data-testid="schedule-match"][data-id="${final.id}"]`).click();
    await expect(page.getByTestId('correct-dialog')).toHaveCount(0);
    await page.goto(`/chief/tournaments/${id}/tables`);
    await expect(page.getByTestId('tables-result').first()).toBeVisible();
    await expect(page.getByTestId('tables-correct')).toHaveCount(0);

    // ── Телефон: те же «Расписание» и протокол ───────────────────────────────
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await expect(page.getByTestId('protocol-state')).toHaveAttribute('data-state', 'final');
    await page.screenshot({ path: `${SHOTS}/phone-schedule.png` });
    await page.getByTestId('protocol-open').click();
    await expect(drawer.getByTestId('protocol-rating-row')).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/phone-protocol.png`, animations: 'disabled' });
  } finally {
    await referee.dispose();
    await page.request.delete(`/api/tournaments/${id}/update/`);
  }
});
