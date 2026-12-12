import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { E2E_ADMIN, E2E_REFEREE } from './global-setup';

/* Формат «До двух поражений» от заведения до сайта ✳ (04.12.2026; ENGINE.md «Двойное выбывание» → «В продукте»,
   SITE.md «Страница соревнования»).

   Администратор (он же главный судья и председатель ГСК проверок) заводит турнир окном «Новый турнир» с форматом
   «До двух поражений»; восемь спортсменов засева, учётка судьи проверок — судья стола. Главный судья в «Расписании»
   собирает черновик кнопкой «Сформировать» — сетка федерации 8-2: матчи верхней сетки строками с подписью
   раздела, в «Сетке» — разделы и номера встреч 1…14. «На согласование» → «Утвердить» — турнир идёт. Судья стола
   подтверждает все 14 встреч (ручка счёта, как в проверке плей-офф); проигравший первой встречи оказывается в
   нижней сетке. Итоговый протокол показывает места 1…8. Опубликованная страница `/competitions/<id>` показывает
   сетку разделами: окно в один раздел, «Нижняя», «Вся сетка». Протокол закрыт, сутки прошли (`settle_protocols`) —
   на сайте «Результаты» 1…8. Турнир удаляется в конце. */

test.use({ actionTimeout: 15_000 });

const SHOTS = 'test-results/double-elimination';

type Person = { id: string; name: string };
type SMatch = { id: number; stage: string; number: number; group_name: string; status: string; player1: Person; player2: Person };

function manage(...args: string[]) {
  const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  return execFileSync(process.execPath, [tsx, '--conditions=react-server', '--env-file-if-exists=.env.local', 'scripts/manage.ts', ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
}

test('до двух поражений: заведение, расписание, игра до конца, места, сетка в кабинете и на сайте', async ({ page, playwright }) => {
  test.setTimeout(420_000);
  await signIn(page, E2E_ADMIN);
  await page.waitForURL((url) => url.pathname === '/dashboard');

  // ── «Новый турнир» с форматом «До двух поражений» ───────────────────────
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), 20, 12);
  const mm = String(day.getMonth() + 1).padStart(2, '0');
  const name = `[e2e] До двух поражений ${Date.now()}`;
  await page.getByRole('button', { name: 'Новый турнир' }).click();
  const form = page.getByTestId('tournament-create');
  await form.getByLabel('Название').fill(name);
  const dates = form.getByTestId('tournament-date');
  await dates.locator('[data-type="day"]').first().click();
  await page.keyboard.type('20' + mm + day.getFullYear());
  await dates.locator('[data-type="day"]').nth(1).click();
  await page.keyboard.type('20' + mm + day.getFullYear());
  await form.getByRole('button', { name: /До одного поражения/ }).click();
  await page.getByRole('option', { name: 'До двух поражений' }).click();
  await expect(form.getByLabel('Игроков в группе')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/create.png` });
  await form.getByRole('button', { name: 'Завести' }).click();
  await expect(form).toHaveCount(0);

  const created = ((await (await page.request.get('/api/tournaments/')).json()) as { id: string; name: string; format: string }[]).find((t) => t.name === name)!;
  expect(created.format).toBe('double_elimination');
  const id = created.id;
  const referee = await playwright.request.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3000}` });
  const schedule = async () => (await (await page.request.get(`/api/tournaments/${id}/schedule/`)).json()) as { matches: SMatch[] };

  try {
    const candidates = async (role: string, q = '') =>
      (await (await page.request.get(`/api/tournaments/${id}/candidates/?role=${role}&q=${encodeURIComponent(q)}`)).json()) as { id: string; name: string; email: string | null }[];
    // Разные фамилии — чтобы сетка на снимках читалась (у засева бывают однофамильцы).
    const names = new Set<string>();
    const pool = (await candidates('player')).filter((c) => !(c.email ?? '').startsWith('e2e-') && !names.has(c.name) && !!names.add(c.name));
    for (const p of pool.slice(0, 8)) {
      expect((await page.request.post(`/api/tournaments/${id}/participants/`, { data: { user_id: p.id } })).status()).toBe(201);
    }
    for (const [email, position] of [[E2E_ADMIN.email, 'chief_referee'], [E2E_REFEREE.email, 'referee']]) {
      const [u] = await candidates('referee', email);
      expect((await page.request.post(`/api/tournaments/${id}/referees/`, { data: { user_id: u.id, position } })).status()).toBe(201);
    }

    // ── Главный судья: «Расписание» → «Автоматически» → «Сформировать» ────────
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await page.getByTestId('results-way-auto').click();
    await expect(page.getByTestId('schedule-format')).toHaveAttribute('data-format', 'double_elimination');
    await page.getByTestId('schedule-next').click();
    await page.getByTestId('schedule-next').click();
    await page.getByTestId('schedule-next').click();
    await page.getByTestId('schedule-build').click();
    const rows = page.locator('[data-testid="schedule-match"][data-stage="playoff"]');
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText('Верхняя сетка');
    await page.screenshot({ path: `${SHOTS}/schedule-draft.png` });

    await page.goto(`/chief/tournaments/${id}/schedule?view=bracket`);
    const map = page.getByTestId('playoff-map');
    await expect(map).toHaveAttribute('data-kind', 'double');
    await expect(map.getByTestId('double-match')).toHaveCount(14);
    await expect(map.getByTestId('double-section')).toHaveCount(3);
    await expect(map.locator('[data-testid="double-match"][data-number="10"]')).toContainText('Проигравший № 6');
    await expect(map.locator('[data-testid="double-match"][data-number="7"]')).toContainText('Места 1–2');
    // У сетки по листу групп нет — «Группы» неактивны ✳ (07.12.2026); над колонками — круги.
    await expect(page.getByTestId('nav-sub').filter({ hasText: 'Группы' })).toBeDisabled();
    await expect(map.getByTestId('double-section').first().getByTestId('double-round')).toHaveText(['Круг 1', 'Круг 2', 'Круг 3']);
    await page.screenshot({ path: `${SHOTS}/platform-bracket-draft.png`, fullPage: true });

    // ── «На согласование» → председатель ГСК «Утвердить» ──────────────────────
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await page.getByTestId('schedule-submit').click();
    await page.getByTestId('schedule-approve').click();
    await page.getByTestId('schedule-approve-send').click();
    await expect(page.getByTestId('schedule-approve')).toHaveCount(0);
    const started = (await (await page.request.get(`/api/tournaments/${id}/`)).json()) as { status: string };
    expect(started.status).toBe('in_progress');

    // ── Судья стола доводит сетку до конца ───────────────────────────────────
    await referee.post('/api/auth/login/email/', { data: E2E_REFEREE });
    const firstMatch = (await schedule()).matches.find((m) => m.stage === 'playoff' && m.number === 1)!;
    for (let guard = 0; guard < 20; guard++) {
      const open = (await schedule()).matches.filter((m) => m.stage === 'playoff' && m.status !== 'finished');
      if (!open.length) break;
      for (const m of open) {
        const r = await referee.post(`/api/tournaments/${id}/group-matches/${m.id}/scoring/`, { data: { action: 'submit', score1: 3, score2: 1 } });
        expect(r.status(), await r.text()).toBe(200);
      }
    }
    const played = (await schedule()).matches.filter((m) => m.stage === 'playoff');
    expect(played.filter((m) => m.status !== 'finished')).toEqual([]);
    expect(played.map((m) => m.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    // Проигравший встречи 1 (второй игрок — счёт 3 : 1 у первого) сыграл встречу 8 нижней сетки.
    const eight = played.find((m) => m.number === 8)!;
    expect([eight.player1.id, eight.group_name]).toEqual([firstMatch.player2.id, 'Нижняя сетка']);

    await page.goto(`/chief/tournaments/${id}/schedule?view=bracket`);
    await expect(map.locator('[data-testid="double-match"][data-status="done"]')).toHaveCount(14);
    await expect(map.locator('[data-testid="double-match"][data-number="1"] [data-testid="double-row"][data-won="true"]')).toContainText(
      firstMatch.player1.name.split(' ')[0],
    );
    await page.screenshot({ path: `${SHOTS}/platform-bracket-played.png`, fullPage: true });

    // Обзор турнира — только верхняя сетка.
    await page.goto(`/chief/tournaments/${id}/info`);
    const overview = page.getByTestId('overview-bracket').getByTestId('playoff-map');
    await expect(overview).toHaveAttribute('data-kind', 'double');
    await expect(overview.getByTestId('double-section')).toHaveCount(1);
    await expect(overview.getByTestId('double-section')).toHaveAttribute('data-section', 'upper');

    // ── Итоговый протокол: места 1…8 ─────────────────────────────────────────
    const view = page.getByTestId('protocol-view');
    await page.goto(`/dashboard/tournaments/${id}/protocol`);
    await expect(view).toHaveAttribute('data-state', 'played');
    await expect(view.getByTestId('results-row')).toHaveCount(8);
    await page.screenshot({ path: `${SHOTS}/protocol-places.png`, animations: 'disabled' });

    // ── Сайт: сетка разделами ────────────────────────────────────────────────
    expect((await page.request.post(`/api/tournaments/${id}/publish/`, { data: {} })).status()).toBe(201);
    await page.goto(`/competitions/${id}?tab=bracket`);
    const site = page.getByTestId('competition-bracket');
    await expect(site).toHaveAttribute('data-kind', 'double');
    await expect(site.getByTestId('bracket-stage')).toHaveText(['UB', 'LB']);
    await expect(site.getByTestId('double-match')).toHaveCount(7);
    await expect(site.getByTestId('double-section')).toHaveAttribute('data-section', 'upper');
    await site.getByTestId('competition-bracket-section').or(site).screenshot({ path: `${SHOTS}/site-bracket-upper.png` });
    await site.getByTestId('bracket-stage').nth(1).click();
    await expect(site.getByTestId('double-section')).toHaveAttribute('data-section', 'lower');
    await expect(site.locator('[data-testid="double-match"][data-number="10"]')).toBeVisible();
    await site.screenshot({ path: `${SHOTS}/site-bracket-lower.png` });
    await site.getByTestId('bracket-all').click();
    // «Места» на сайте не показываются ✳ 11.12.2026 (просьба владельца продукта): «Вся сетка» — верхняя и нижняя.
    await expect(site.getByTestId('double-section')).toHaveCount(2);
    await expect(site.locator('[data-testid="double-section"][data-section="places"]')).toHaveCount(0);
    await site.screenshot({ path: `${SHOTS}/site-bracket-all.png` });
    // Телефон: окно в один раздел, сетка прокручивается вбок.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(site.getByTestId('double-section')).toHaveCount(1);
    await expect(site.getByTestId('bracket-all')).toBeHidden();
    await site.screenshot({ path: `${SHOTS}/site-bracket-phone.png` });
    await page.setViewportSize({ width: 1280, height: 720 });

    // ── Протокол закрыт, сутки прошли — на сайте «Результаты» ────────────────
    await page.goto(`/chief/tournaments/${id}/schedule`);
    await page.getByTestId('protocol-close').click();
    await page.getByTestId('protocol-close-ok').click();
    await expect(page.getByTestId('protocol-close')).toHaveCount(0);
    expect(manage('settle_protocols', '--as-of', new Date(Date.now() + 25 * 3600_000).toISOString())).toContain('Завершено турниров: 1');
    await page.goto(`/competitions/${id}`);
    await expect(page.getByTestId('competition-placing')).toHaveCount(8);
    await expect(page.getByTestId('competition-placing').first()).toHaveAttribute('data-place', '1');
    await page.getByTestId('competition-results').screenshot({ path: `${SHOTS}/site-results.png` });
  } finally {
    await referee.dispose();
    await page.request.delete(`/api/tournaments/${id}/update/`);
  }
});
