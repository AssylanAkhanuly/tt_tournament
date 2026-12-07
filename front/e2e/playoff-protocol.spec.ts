import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test, type APIRequestContext } from '@playwright/test';

import { E2E_ADMIN, E2E_REFEREE } from './global-setup';

/* Ход турнира до конца ✳ (30.11.2026; RATING.md §5 «Итоговый протокол», flows/06 Э6.6–Э6.7; с 07.12.2026 — на
   формате «Группы»: «Группы и плей-офф» только в архиве, новые так не завести).

   Администратор (своя API-сессия) заводит рейтинговый турнир «Группы»: четыре спортсмена засева — одна группа из
   четырёх, туры по протоколу федерации «Ш4»; сам — главный судья, учётка судьи проверок — судья стола; расписание
   на два стола отправлено. Судья стола подтверждает все шесть матчей группы — плей-офф не заводится, турнир
   сыгран. Главный судья: «Протокол» → «Закрыть протокол» → «Правка до …»; щелчок по последнему матчу — «Исправить
   счёт» с основанием, правка — в протоколе. Сутки проходят (команда `settle_protocols --as-of`) — протокол закрыт
   окончательно, рейтинг пересчитан, править больше нечего. Турнир удаляется в конце. */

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

test('«Группы»: группа до конца без плей-офф, правка с основанием, закрытие протокола и рейтинг через сутки', async ({ page, playwright }) => {
  test.setTimeout(300_000);
  await page.request.post('/api/auth/login/email/', { data: E2E_ADMIN });
  const created = await page.request.post('/api/tournaments/', {
    data: {
      name: `[e2e] Протокол ${Date.now()}`, starts_at: new Date(2026, 10, 24, 12).toISOString(), format: 'groups',
      group_size: 4, games_to_win: 3, is_rating: true,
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

    // ── Судья стола подтверждает группу — плей-офф нет ──────────────────────
    await referee.post('/api/auth/login/email/', { data: E2E_REFEREE });
    const groups = (await schedule()).matches.filter((m) => m.stage === 'group');
    expect(groups).toHaveLength(6);
    await submitAll(referee, id, groups);
    expect((await schedule()).matches.filter((m) => m.stage === 'playoff')).toHaveLength(0);
    const final = (await schedule()).matches.filter((m) => m.stage === 'group').at(-1)!;
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await expect(page.locator('[data-testid="schedule-match"][data-stage="playoff"]')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/schedule-groups.png` });

    // ── Главный судья закрывает протокол — «Отправить в ГСК» в нижней полосе ✳ (01.12.2026) ─
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await page.getByTestId('protocol-close').click();
    await page.getByTestId('protocol-close-ok').click();
    await expect(page.getByText('Протокол отправлен в ГСК')).toBeVisible();
    await expect(page.getByTestId('protocol-close')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/protocol-closed.png`, animations: 'disabled' });
    // У председателя ГСК (права у E2E-администратора) — вкладка «Протокол» с точкой.
    const view = page.getByTestId('protocol-view');
    await page.goto(`/dashboard/tournaments/${id}/protocol`);
    await expect(view).toHaveAttribute('data-state', 'closed');
    await page.goto(`/chief/tournaments/${id}/schedule`);

    // ── «Исправить счёт» у последнего матча группы: основание обязательно, правка — в протоколе ─
    await page.locator(`[data-testid="schedule-match"][data-id="${final.id}"]`).click();
    const dialog = page.getByTestId('correct-dialog');
    await expect(dialog.getByTestId('correct-match')).toContainText('круг 3');
    await dialog.getByTestId('correct-score1').fill('1');
    await dialog.getByTestId('correct-score1').press('Tab');
    await dialog.getByTestId('correct-score2').fill('3');
    await dialog.getByTestId('correct-score2').press('Tab');
    await expect(dialog.getByTestId('correct-save')).toBeDisabled();
    await dialog.getByTestId('correct-reason').fill('Перепутали стороны в протоколе стола');
    await page.screenshot({ path: `${SHOTS}/correct-dialog.png`, animations: 'disabled' });
    await dialog.getByTestId('correct-save').click();
    await expect(page.getByTestId('correct-dialog')).toHaveCount(0);
    const fixed = (await schedule()).matches.find((m) => m.id === final.id)! as SMatch & { score1: number; score2: number; winner: string };
    expect([fixed.score1, fixed.score2, fixed.winner]).toEqual([1, 3, final.player2.id]);
    await page.goto(`/dashboard/tournaments/${id}/protocol`);
    await expect(view.getByTestId('protocol-correction')).toHaveCount(1);
    await expect(view.getByTestId('protocol-correction')).toContainText('A · М6');
    await expect(view.getByTestId('protocol-correction-reason')).toHaveText('Перепутали стороны в протоколе стола');
    await page.screenshot({ path: `${SHOTS}/protocol-correction.png`, animations: 'disabled' });

    // «Столы»: правка у главного судьи и там.
    await page.goto(`/chief/tournaments/${id}/tables`);
    await expect(page.getByTestId('tables-correct').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/tables.png` });

    // ── Сутки прошли: турнир завершён, рейтинг пересчитан, правки нет ────────
    const out = manage('settle_protocols', '--as-of', new Date(Date.now() + 25 * 3600_000).toISOString());
    expect(out).toContain('Завершено турниров: 1');
    await page.goto(`/dashboard/tournaments/${id}/protocol`);
    await expect(view).toHaveAttribute('data-state', 'final');
    await expect(view.getByTestId('results-row')).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/protocol-final.png`, animations: 'disabled' });
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await page.locator(`[data-testid="schedule-match"][data-id="${final.id}"]`).click();
    await expect(page.getByTestId('correct-dialog')).toHaveCount(0);
    await page.goto(`/chief/tournaments/${id}/tables`);
    await expect(page.getByTestId('tables-result').first()).toBeVisible();
    await expect(page.getByTestId('tables-correct')).toHaveCount(0);

    // ── Телефон: вкладка «Протокол» ──────────────────────────────────────────
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/dashboard/tournaments/${id}/protocol`);
    await expect(view.getByTestId('results-row')).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/phone-protocol.png`, animations: 'disabled' });
  } finally {
    await referee.dispose();
    await page.request.delete(`/api/tournaments/${id}/update/`);
  }
});
