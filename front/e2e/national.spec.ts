import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

import {
  E2E_ADMIN,
  E2E_COACH,
  E2E_DOCTOR,
  E2E_NATIONAL_COACH,
  E2E_PERSONAL_COACH,
  E2E_PSYCHOLOGIST,
  E2E_TEAM_COACH,
} from './global-setup';

/* Национальная команда ✳ (19.11.2026, NATIONAL.md) — сквозные сценарии ролей:
   1) главный тренер вносит в сборную и ведёт план, врач — медкарту, тренеру
      из неё — ограничение без диагноза;
   2) личный тренер составляет план и отправляет на согласование, главный
      возвращает с комментарием и согласует; тренер сборной видит свою группу
      без правки; психолог ведёт спортивную карточку, которой нет у штаба;
   3) штаб заводит сбор в календаре подготовки, старший тренер региона подаёт
      рапорт на своего спортсмена, главный тренер возвращает, автор
      дорабатывает, главный согласует — история из четырёх шагов.
   Спортсмены и мероприятия «[e2e] » сносит засев. */

/** Набрать дату в `DateInput` (HeroUI DatePicker): сегменты по-русски — день, месяц, год. */
async function typeDate(page: Page, testId: string, value: string) {
  const [y, m, d] = value.split('-');
  await page.getByTestId(testId).locator('[data-type="day"]').click();
  await page.keyboard.type(d + m + y);
}

const iso = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function signIn(browser: Browser, account: { email: string; password: string }, home: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(account.email);
  await page.getByLabel('Пароль').fill(account.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === home);
  return page;
}

async function pick(page: Page, testId: string, option: string) {
  await page.getByTestId(testId).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function apiAs(request: APIRequestContext, account: { email: string; password: string }) {
  const r = await request.post('/api/auth/login/email/', { data: { email: account.email, password: account.password } });
  expect(r.status()).toBe(200);
}

async function makeAthlete(request: APIRequestContext, name: string, region = 'Астана') {
  await apiAs(request, E2E_ADMIN);
  const r = await request.post('/api/rating/athletes/', { data: { name, sex: 'm', region, birth_year: 2009 } });
  expect(r.status(), await r.text()).toBe(201);
}

/** Член сборной через API главного тренера, с личным тренером. */
async function makeMember(request: APIRequestContext, name: string, ageGroup: string) {
  await makeAthlete(request, name);
  await apiAs(request, E2E_NATIONAL_COACH);
  const cands = (await (await request.get('/api/national/members/candidates/?q=' + encodeURIComponent(name))).json()) as { id: string; name: string }[];
  const user = cands.find((c) => c.name === name)!;
  const m = await request.post('/api/national/members/', { data: { user_id: user.id, age_group: ageGroup } });
  expect(m.status(), await m.text()).toBe(201);
  const id = ((await m.json()) as { id: string }).id;
  const coaches = (await (await request.get('/api/national/members/personal-coaches/')).json()) as { id: string; name: string }[];
  const coach = coaches.find((c) => c.name === 'Личный тренер (проверки)')!;
  expect((await request.patch(`/api/national/members/${id}/`, { data: { personal_coach_id: coach.id } })).status()).toBe(200);
  return id;
}

/** Состав — карточки ✳ (22.11.2026): щелчок выбирает спортсмена, панель
 *  справа показывает его, «Открыть профиль» ведёт в профиль. */
async function openMember(page: Page, athlete: string) {
  await page.locator(`[data-testid="member-row"][data-name="${athlete}"]`).click();
  await expect(page.getByTestId('roster-detail')).toHaveAttribute('data-name', athlete);
  await page.getByTestId('member-open').click();
}

test('сборная: тренер — состав и план, врач — медкарта, тренеру — ограничение без диагноза', async ({ browser, request }) => {
  // Сценарий длинный (три учётки, план, карта осмотра) — больше 30 с по умолчанию.
  test.setTimeout(90_000);
  const stamp = Date.now();
  const athlete = `[e2e] Сборная ${stamp}`;
  await makeAthlete(request, athlete);

  const coach = await signIn(browser, E2E_NATIONAL_COACH, '/national');
  await coach.getByTestId('member-add-open').click();
  const add = coach.getByTestId('member-add');
  await add.getByTestId('member-search').fill(String(stamp));
  await add.locator(`[data-testid="member-candidate"][data-name="${athlete}"]`).click();
  await pick(coach, 'member-age-group', 'Юноши');
  await add.getByTestId('member-add-submit').click();
  await expect(add).toHaveCount(0);
  const row = coach.locator(`[data-testid="member-row"][data-name="${athlete}"]`);
  await expect(row).toContainText('Юноши');
  await expect(row.getByTestId('member-plan')).toHaveText('Нет');
  await expect(row.getByTestId('clearance')).toHaveAttribute('data-status', 'none');
  // Без снимка — заглушка: контур игрока своего пола ✳ (27.11.2026).
  await expect(row.getByTestId('member-photo')).toHaveAttribute('data-photo', 'no');
  await expect(row.getByTestId('member-photo')).toHaveAttribute('src', /\/national\/players\/outline-[mf]\.webp$/);
  // Вид «Таблица»: та же строка с аватаром-заглушкой, вид — в адресе.
  await coach.getByTestId('roster-view-table').click();
  await coach.waitForURL(/view=table/);
  const trow = coach.locator(`[data-testid="member-table-row"][data-name="${athlete}"]`);
  await expect(trow.getByTestId('member-avatar')).toHaveAttribute('data-photo', 'no');
  await expect(trow).toContainText('Юноши');
  await coach.getByTestId('roster-view-grid').click();
  await expect(row).toBeVisible();

  // Карточка — профиль ✳ (22.11.2026): сайдбар — меню кабинета, вкладок нет —
  // разделы открываются из блоков профиля.
  await openMember(coach, athlete);
  await coach.waitForURL(/\/national\/members\/[0-9a-f-]{36}$/);
  const memberUrl = coach.url();
  await expect(coach.getByTestId('member-name')).toHaveText(athlete);
  await expect(coach.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Состав сборной' })).toHaveAttribute('aria-current', 'true');
  await expect(coach.getByRole('navigation', { name: 'Вкладки страницы' })).toHaveCount(0);
  await expect(coach.getByTestId('member-crown')).toBeVisible();
  await expect(coach.getByTestId('profile-points')).toContainText('Плана нет');
  await expect(coach.getByTestId('member-photo-ring')).toHaveAttribute('data-status', 'none');
  await expect(coach.getByTestId('profile-medical').getByTestId('clearance')).toContainText('Допуск не внесён');
  await expect(coach.getByTestId('profile-h2h')).toContainText('Встреч нет');
  await expect(coach.getByTestId('strip-age-group')).toHaveText('Юноши');
  await expect(coach.getByTestId('profile-rating-chart').locator('canvas')).toBeVisible();
  await coach.getByTestId('rating-period-3m').click();
  await expect(coach.getByTestId('profile-rating-chart')).toHaveAttribute('data-points', '1');
  await coach.getByTestId('profile-plan-open').click();
  await coach.waitForURL(/\/plan$/);
  await coach.getByTestId('plan-create-open').click();
  await coach.getByTestId('plan-goal').fill('Отбор на чемпионат Азии');
  await coach.getByTestId('plan-create-submit').click();
  await expect(coach.getByTestId('plan-progress')).toHaveText('0 из 0');
  for (const title of ['Подача короткая под правую', 'Приём длинной подачи']) {
    await coach.getByTestId('item-create-open').click();
    await coach.getByTestId('item-title').fill(title);
    await coach.getByTestId('item-create-submit').click();
    await expect(coach.locator(`[data-testid="item-row"][data-title="${title}"]`)).toBeVisible();
  }
  await coach.locator('[data-testid="item-row"][data-title="Подача короткая под правую"]').getByTestId('item-done').click();
  await expect(coach.getByTestId('plan-progress')).toHaveText('1 из 2');
  // Профиль: степпер — выполненный шаг, затем текущий.
  await coach.getByTestId('page-back').click();
  await coach.waitForURL((url) => url.href === memberUrl);
  const points = coach.getByTestId('profile-point');
  await expect(points).toHaveCount(2);
  await expect(points.first()).toHaveAttribute('data-step', 'done');
  await expect(points.last()).toHaveAttribute('data-title', 'Приём длинной подачи');
  await expect(points.last()).toHaveAttribute('data-step', 'current');
  await expect(coach.getByTestId('profile-points').getByTestId('progress-ring')).toHaveAttribute('data-done', '1');
  await coach.screenshot({ path: 'test-results/national/profile.png', fullPage: true });
  await coach.getByTestId('profile-medical-open').click();
  await coach.waitForURL((url) => url.pathname.endsWith('/medical'));
  await coach.getByTestId('home-link').click();
  await coach.waitForURL((url) => url.pathname === '/national');
  await expect(row.getByTestId('member-plan')).toHaveText('1 из 2');

  const doctor = await signIn(browser, E2E_DOCTOR, '/doctor');
  const drow = doctor.locator(`[data-testid="member-row"][data-name="${athlete}"]`);
  await expect(drow).toBeVisible();
  await expect(drow.getByTestId('member-plan')).toHaveCount(0);
  await expect(doctor.getByTestId('member-add-open')).toHaveCount(0);
  await openMember(doctor, athlete);
  await doctor.waitForURL(/\/doctor\/members\/[0-9a-f-]{36}$/);
  await expect(doctor.getByTestId('profile-points')).toHaveCount(0);
  await doctor.getByTestId('profile-medical-open').click();
  await doctor.waitForURL(/\/doctor\/members\/[0-9a-f-]{36}\/medical$/);

  // Допуск и ограничение — в карте осмотра ✳ (04.12.2026: вкладки «Записи» нет, медкарта — таблица осмотров).
  await doctor.getByTestId('umo-new').click();
  await doctor.getByTestId('umo-exam').getByTestId('umo-date').fill(iso(0));
  await doctor.getByTestId('umo-exam').getByTestId('umo-exam-save').click();
  await doctor.getByTestId('umo-exam-row').click();
  await doctor.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'Допуск', exact: true }).click();
  await typeDate(doctor, 'umo-card-clearance', iso(180));
  await doctor.getByTestId('umo-card-limit').fill('Без прыжковой работы');
  await typeDate(doctor, 'umo-card-limit-until', iso(14));
  await doctor.getByTestId('umo-card-save').click();
  await expect(doctor.getByTestId('umo-card-limit')).toHaveValue('Без прыжковой работы');
  await doctor.getByRole('button', { name: 'Медкарта' }).click();
  await doctor.waitForURL(/\/medical$/);
  await doctor.getByTestId('page-back').click();
  await expect(doctor.getByTestId('profile-medical').getByTestId('clearance')).toHaveAttribute('data-status', 'ok');
  await expect(doctor.getByTestId('profile-medical').getByTestId('clearance')).toContainText('Допущен');
  await expect(doctor.getByTestId('profile-limits')).toHaveText('1');
  await expect(doctor.getByTestId('member-photo-ring')).toHaveAttribute('data-status', 'ok');

  // Главный тренер: медкарта — та же таблица осмотров на чтение, ограничение — в карте осмотра.
  await coach.goto(memberUrl + '/medical');
  await expect(coach.getByTestId('umo-new')).toHaveCount(0);
  await coach.getByTestId('umo-exam-row').click();
  await coach.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'Допуск', exact: true }).click();
  await expect(coach.getByTestId('umo-card-limit-view')).toContainText('Без прыжковой работы');
  await expect(coach.getByTestId('umo-card-edit')).toHaveCount(0);
});

test('сборная: личный тренер составляет план, главный возвращает и согласует; тренер группы и психолог', async ({ browser, request }) => {
  // Сценарий длинный (пять учёток) — больше 30 с по умолчанию.
  test.setTimeout(90_000);
  const stamp = Date.now();
  const athlete = `[e2e] Личный ${stamp}`;
  const memberId = await makeMember(request, athlete, 'junior');

  // Личный тренер: план и отправка на согласование.
  const personal = await signIn(browser, E2E_PERSONAL_COACH, '/personal-coach');
  await openMember(personal, athlete);
  await personal.waitForURL(/\/personal-coach\/members\/[0-9a-f-]{36}$/);
  await personal.getByTestId('profile-plan-open').click();
  await personal.waitForURL(/\/plan$/);
  await personal.getByTestId('plan-create-open').click();
  await personal.getByTestId('plan-goal').fill('Первенство Азии');
  await personal.getByTestId('plan-create-submit').click();
  await expect(personal.getByTestId('plan-status')).toHaveAttribute('data-status', 'draft');
  await personal.getByTestId('item-create-open').click();
  await personal.getByTestId('item-title').fill('Топспин с подрезки');
  await personal.getByTestId('item-create-submit').click();
  await personal.getByTestId('plan-submit').click();
  await expect(personal.getByTestId('plan-status')).toHaveAttribute('data-status', 'submitted');
  await expect(personal.getByTestId('item-create-open')).toHaveCount(0);

  // Главный тренер: возврат с комментарием.
  const coach = await signIn(browser, E2E_NATIONAL_COACH, '/national');
  await coach.goto(`/national/members/${memberId}`);
  await expect(coach.getByTestId('strip-personal-coach')).toContainText('Личный тренер (проверки)');
  await coach.goto(`/national/members/${memberId}/plan`);
  await expect(coach.getByTestId('plan-status')).toHaveAttribute('data-status', 'submitted');
  await coach.getByTestId('plan-return-open').click();
  await coach.getByTestId('plan-return-comment').fill('Добавьте сбор');
  await coach.getByTestId('plan-return-submit').click();
  await expect(coach.getByTestId('plan-status')).toHaveAttribute('data-status', 'returned');

  // Личный тренер видит комментарий и отправляет снова; главный согласует.
  await personal.reload();
  await expect(personal.getByTestId('plan-review-comment')).toContainText('Добавьте сбор');
  await personal.getByTestId('plan-submit').click();
  await expect(personal.getByTestId('plan-status')).toHaveAttribute('data-status', 'submitted');
  await coach.reload();
  await coach.getByTestId('plan-approve').click();
  await expect(coach.getByTestId('plan-status')).toHaveAttribute('data-status', 'approved');
  await expect(coach.getByRole('button', { name: 'Спортивная карточка', exact: true })).toHaveCount(0);
  await coach.screenshot({ path: 'test-results/national/plan-approved.png' });

  // Тренер юношей: видит спортсмена своей группы, без «Внести» и без правки плана.
  const team = await signIn(browser, E2E_TEAM_COACH, '/national');
  await expect(team.locator(`[data-testid="member-row"][data-name="${athlete}"]`)).toBeVisible();
  await expect(team.getByTestId('member-add-open')).toHaveCount(0);
  await team.goto(`/national/members/${memberId}/plan`);
  await expect(team.getByTestId('plan-status')).toHaveAttribute('data-status', 'approved');
  await expect(team.getByTestId('item-create-open')).toHaveCount(0);
  await team.goto(`/national/members/${memberId}`);
  await expect(team.getByTestId('member-strip')).toContainText('Личный тренер (проверки)');
  await expect(team.getByTestId('strip-personal-coach')).toHaveCount(0);

  // Психолог: спортивная карточка.
  const psych = await signIn(browser, E2E_PSYCHOLOGIST, '/psychologist');
  await openMember(psych, athlete);
  await psych.waitForURL(/\/psychologist\/members\/[0-9a-f-]{36}$/);
  await expect(psych.getByTestId('profile-points')).toHaveCount(0);
  await psych.getByTestId('profile-sport-open').click();
  await psych.waitForURL(/\/sport$/);
  await psych.getByTestId('sport-add-open').click();
  await psych.getByTestId('sport-text').fill('Волнение в решающих партиях');
  await psych.getByTestId('sport-add-submit').click();
  await expect(psych.getByTestId('sport-row')).toContainText('Волнение в решающих партиях');
});

test('сборная: рапорт старшего тренера региона на сбор календаря подготовки', async ({ browser, request }) => {
  /* Календарь подготовки и рапорты из кабинетов сборной убраны ✳ (22.11.2026,
     решение владельца продукта): сбор заводится ручкой, рапорт подаёт старший
     тренер региона в своём кабинете. Решение по рапорту — тесты бэкенда. */
  const stamp = Date.now();
  const athlete = `[e2e] Рапорт ${stamp}`;
  await makeAthlete(request, athlete, E2E_COACH.region);
  const camp = `[e2e] УТС ${stamp}`;
  expect((await request.post('/api/auth/login/email/', { data: { email: E2E_NATIONAL_COACH.email, password: E2E_NATIONAL_COACH.password } })).status()).toBe(200);
  expect((await request.post('/api/national/events/', { data: { kind: 'camp', title: camp, city: 'Щучинск', starts_on: iso(20), ends_on: iso(30) } })).status()).toBe(201);

  const regional = await signIn(browser, E2E_COACH, '/coach');
  await regional.getByRole('button', { name: 'Рапорты', exact: true }).click();
  await regional.waitForURL((url) => url.pathname === '/coach/reports');
  await regional.getByTestId('report-create-open').click();
  const dialog = regional.getByTestId('report-create');
  await pick(regional, 'report-event', `${camp} · ${iso(20).split('-').reverse().join('.')}`);
  await pick(regional, 'report-group', 'Юноши');
  await dialog.getByTestId('report-search').fill(String(stamp));
  await dialog.locator(`[data-testid="report-candidate"][data-name="${athlete}"]`).click();
  await dialog.getByTestId('report-text').fill('Прошу командировать на сбор');
  await dialog.getByTestId('report-submit').click();
  await expect(dialog).toHaveCount(0);
  await expect(regional.locator(`[data-testid="report-row"][data-event="${camp}"]`)).toHaveAttribute('data-status', 'submitted');
});

test('сборная: врач заводит осмотр и заполняет карту состояния, штаб только смотрит и снимков не меняет', async ({ browser, request }) => {
  // Сценарий длинный (две учётки, форма карты, шесть вкладок) — больше 30 с по умолчанию.
  test.setTimeout(90_000);
  const stamp = Date.now();
  const athlete = `[e2e] УМО ${stamp}`;
  const memberId = await makeMember(request, athlete, 'adult');

  // Врач: медкарта — сразу таблица осмотров, без вкладок ✳ (04.12.2026, просьба владельца продукта); осмотр
  // открывается своей страницей, разделы карты — вкладками страницы.
  const doctor = await signIn(browser, E2E_DOCTOR, '/doctor');
  await doctor.goto(`/doctor/members/${memberId}/medical`);
  const tabs = doctor.getByRole('navigation', { name: 'Вкладки страницы' });
  await expect(tabs).toHaveCount(0);
  await expect(doctor.getByTestId('umo-exams').getByTestId('table-empty')).toBeVisible();
  await doctor.getByTestId('umo-new').click();
  const dialog = doctor.getByTestId('umo-exam');
  await dialog.getByTestId('umo-date').fill('2026-08-27');
  await dialog.getByTestId('umo-exam-save').click();
  await expect(dialog).toHaveCount(0);
  await doctor.getByTestId('umo-exam-row').click();
  await doctor.waitForURL(new RegExp(`/doctor/members/${memberId}/medical/[0-9a-f-]+$`));
  // Страница осмотра — один экран; вкладки шапки меняют только правую колонку. Врачу — сразу в правке, «Сохранить»
  // неактивна до изменений.
  await expect(tabs.getByRole('button')).toHaveText(['Показатель', 'Допуск', 'Заключение', 'План']);
  await expect(doctor.getByTestId('umo-card-form')).toBeVisible();
  await expect(doctor.getByTestId('umo-card-save')).toBeDisabled();

  // «Загрузить PDF» ✳ (06.12.2026): чужой PDF (не карта UMO6) сервер разбирает и отклоняет — карта не меняется.
  await expect(doctor.getByTestId('umo-card-pdf')).toBeVisible();
  await doctor.getByTestId('umo-card-pdf-input').setInputFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: plainPdf('Invoice 42') });
  await expect(doctor.getByTestId('umo-card-error')).toHaveText(/Это не карта UMO6/);
  await expect(doctor.getByTestId('umo-card-save')).toBeDisabled();

  // Карта состояния (UMO6): врач вводит баллы, состояния, зону и план — показатель считает сервер.
  // Правка «на теле» ✳ (06.12.2026): точка на фигуре выбирает блок, его поля — в карточке слева.
  const block = async (code: string) => {
    await doctor.locator(`[data-testid="umo-card-tile"][data-code="${code}"]`).click();
    return doctor.locator(`[data-testid="umo-card-row"][data-code="${code}"]`);
  };
  for (const code of ['nutrition', 'oxygen', 'support', 'immune', 'vision', 'liver', 'water']) {
    const row = await block(code);
    await row.getByTestId('umo-card-score').fill('1');
    await row.getByTestId('umo-card-status-ok').click();
  }
  const load = await block('load');
  await load.getByTestId('umo-card-score').fill('0,5');
  await load.getByTestId('umo-card-status-act').click();
  await load.getByTestId('umo-card-note').fill('КФК, белок');
  await (await block('heart')).getByTestId('umo-card-status-checkup').click();
  await block('support');
  // Зоны и анамнез — в окне.
  await doctor.getByTestId('umo-support-open').click();
  await doctor.locator('[data-testid="umo-card-zone-row"][data-zone="back"]').getByTestId('umo-card-zone-level-moderate').click();
  await doctor.getByTestId('umo-support-done').click();
  await expect(doctor.getByTestId('umo-support-dialog')).toHaveCount(0);
  // Правая колонка — вкладками: «Заключение», «План», «Показатель».
  await doctor.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'Заключение', exact: true }).click();
  await doctor.getByTestId('umo-card-main-input').fill('Допуск не получен — дообследование');
  await doctor.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'План', exact: true }).click();
  await doctor.getByTestId('umo-card-plan-add').click();
  await doctor.getByTestId('umo-card-plan-what').fill('Суточное мониторирование ЭКГ по Холтеру');
  await doctor.getByTestId('umo-card-plan-when').fill('до допуска');
  // Предпросмотр считает показатель ещё до сохранения.
  await doctor.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'Показатель', exact: true }).click();
  await expect(doctor.getByTestId('umo-card-form').getByTestId('umo-card-total')).toHaveText('91,4');
  await doctor.getByTestId('umo-card-save').click();
  // Нагрузка 1,5 × 0,5 из весов 8,75: 100 − 8,6 = 91,4. После сохранения изменений нет — «Сохранить» снова неактивна.
  await expect(doctor.getByTestId('umo-card-save')).toBeDisabled();
  await expect(doctor.getByTestId('umo-card-total')).toHaveText('91,4');
  await expect(doctor.getByTestId('umo-card-counts')).toContainText('7 в норме');
  await expect(doctor.getByTestId('umo-card-counts')).toContainText('1 вмешательство');
  await expect(doctor.locator('[data-testid="umo-card-tile"][data-code="heart"]')).toHaveAttribute('data-status', 'checkup');
  await expect(doctor.locator('[data-testid="umo-card-loss"][data-code="load"]')).toContainText('−8,6');
  // Назад — к таблице осмотров: показатель в строке.
  await doctor.getByRole('button', { name: 'Медкарта' }).click();
  await expect(doctor.getByTestId('umo-exam-total')).toHaveText('91,4');
  await doctor.screenshot({ path: 'test-results/national/umo-card.png', fullPage: true });

  // Штаб: карта видна только для просмотра ✳ (решение владельца продукта).
  const coach = await signIn(browser, E2E_NATIONAL_COACH, '/national');
  await coach.goto(`/national/members/${memberId}/medical`);
  await expect(coach.getByTestId('umo-new')).toHaveCount(0);
  await coach.getByTestId('umo-exam-row').click();
  await expect(coach.getByTestId('umo-card-total')).toHaveText('91,4');
  await expect(coach.getByTestId('umo-card-form')).toHaveCount(0);
  await expect(coach.getByTestId('umo-card-save')).toHaveCount(0);
  await coach.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'Заключение', exact: true }).click();
  await expect(coach.getByTestId('umo-card-main')).toHaveText('Допуск не получен — дообследование');
  await coach.getByRole('navigation', { name: 'Вкладки страницы' }).getByRole('button', { name: 'План', exact: true }).click();
  await expect(coach.getByTestId('umo-card-plan-row')).toHaveCount(1);
  await coach.locator('[data-testid="umo-card-tile"][data-code="support"]').click();
  await expect(coach.locator('[data-testid="umo-card-zone"][data-zone="back"]')).toHaveAttribute('data-level', 'moderate');
  await expect(coach.getByTestId('umo-new')).toHaveCount(0);
  // Снимки меняет только сам спортсмен ✳ (22.11.2026): у штаба кнопок нет.
  await coach.goto(`/national/members/${memberId}`);
  await expect(coach.getByTestId('member-figure')).toHaveAttribute('data-photo', 'no');
  await expect(coach.getByTestId('image-open-figure')).toHaveCount(0);
  await expect(coach.getByTestId('image-open-avatar')).toHaveCount(0);
});

/** Одностраничный PDF с одной строкой латиницы — «чужой» файл для кнопки «Загрузить PDF». */
function plainPdf(text: string): Buffer {
  const stream = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
