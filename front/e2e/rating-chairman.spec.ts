import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { E2E_GSK } from './global-setup';
import { xlsxColumn } from './xlsx';

/* Экраны председателя ГСК ✳ (30.11.2026): загрузка рейтинг-листа из Excel с
   проверкой перед записью, отбор листа по региону, личные данные спортсмена,
   выгрузка истории карточки и изменений по турниру, возрастные категории
   турнира после заведения.

   Утверждения конкретные: после «Проверить» в базе ничего нет, а показаны ровно
   двое из файла; после «Загрузить» оба в листе со своим рейтингом, а повторная
   проверка заводит ноль; отбор «Астана» оставляет только Астану; правка
   региона видна в шапке и строкой истории; файлы открываются и сверяются по
   ячейкам. Всё, что заводится, — «[e2e] …»: засев сносит это перед прогоном. */

test.use({ actionTimeout: 15_000 });
test.describe.configure({ mode: 'serial' });

const SHOTS = 'test-results/rating-chairman/';
const FIXTURE = path.join(__dirname, 'fixtures', 'rating-list-e2e.xlsx');
const IVAN = '[e2e] Импортов Иван';
const PETR = '[e2e] Загрузов Пётр';

async function signIn(page: Page, next: string) {
  await page.goto('/login?next=' + encodeURIComponent(next));
  await page.getByLabel('Эл. почта').fill(E2E_GSK.email);
  await page.getByLabel('Пароль').fill(E2E_GSK.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === next);
}

const row = (page: Page, name: string) => page.locator('[data-testid="rating-row"][data-player="' + name + '"]');
const listed = async (page: Page, name: string) =>
  ((await (await page.request.get('/api/rating/?all=1&q=' + encodeURIComponent(name))).json()) as { count: number; results: { user_id: string; value: string }[] });

test('загрузка листа из Excel: проверка ничего не пишет, «Загрузить» заводит, повтор — ноль', async ({ page }) => {
  await signIn(page, '/gsk');
  expect((await listed(page, '[e2e] ')).count).toBe(0);

  await page.getByTestId('rating-more').click();
  await page.getByTestId('rating-import').click();
  const dialog = page.getByTestId('import-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('import-check')).toBeDisabled();
  await dialog.getByTestId('import-files').setInputFiles(FIXTURE);
  await expect(dialog.getByTestId('import-file-list')).toContainText('rating-list-e2e.xlsx');
  await dialog.getByTestId('import-check').click();

  await expect(dialog.getByTestId('import-created')).toHaveText('2');
  await expect(dialog.getByTestId('import-rows')).toHaveText('2');
  await expect(dialog.getByTestId('import-row')).toHaveCount(2);
  await expect(dialog.locator('[data-testid="import-row"][data-player="' + IVAN + '"]')).toContainText('12.03.2008');
  await expect(dialog.locator('[data-testid="import-row"][data-player="' + IVAN + '"]')).toContainText('Астана');
  await expect(dialog.locator('[data-testid="import-row"][data-player="' + IVAN + '"]')).toContainText('12,50');
  await expect(dialog.locator('[data-testid="import-row"][data-player="' + PETR + '"]')).toContainText('Павлодарская область');
  await page.screenshot({ path: SHOTS + 'import-preview.png' });
  // Проверка — пробная: в рейтинге их ещё нет.
  expect((await listed(page, '[e2e] ')).count).toBe(0);

  await dialog.getByTestId('import-apply').click();
  await expect(dialog.getByTestId('import-created')).toHaveText('2');
  await expect(dialog.getByText('Заведено', { exact: true })).toBeVisible();
  await page.screenshot({ path: SHOTS + 'import-done.png' });
  const ivan = (await listed(page, IVAN)).results;
  expect(ivan.map((r) => r.value)).toEqual(['12.50']);
  expect((await listed(page, PETR)).results.map((r) => r.value)).toEqual(['7.00']);
  await dialog.getByRole('button', { name: 'Закрыть' }).first().click();

  // Лист перечитан: новый спортсмен находится поиском сразу.
  await page.getByPlaceholder('Фамилия или регион').fill('[e2e] Импортов');
  await expect(row(page, IVAN)).toBeVisible();
  await expect(row(page, IVAN).getByTestId('rating-value')).toHaveText('12,50');

  // Тот же файл ещё раз — «тот же человек» не заводится второй раз.
  await page.getByTestId('rating-more').click();
  await page.getByTestId('rating-import').click();
  await page.getByTestId('import-dialog').getByTestId('import-files').setInputFiles(FIXTURE);
  await page.getByTestId('import-dialog').getByTestId('import-check').click();
  await expect(page.getByTestId('import-dialog').getByTestId('import-created')).toHaveText('0');
  await expect(page.getByTestId('import-dialog').getByTestId('import-existing')).toHaveText('2');
  await expect(page.getByTestId('import-dialog').getByTestId('import-apply')).toBeDisabled();
});

test('чужой файл отказан с причиной сервера, ничего не заведено', async ({ page }) => {
  await signIn(page, '/gsk');
  await page.getByTestId('rating-more').click();
  await page.getByTestId('rating-import').click();
  const dialog = page.getByTestId('import-dialog');
  await dialog.getByTestId('import-files').setInputFiles({ name: 'notes.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('не таблица') });
  await dialog.getByTestId('import-check').click();
  await expect(dialog.getByTestId('chairman-error')).toHaveText('Файл не читается как Excel .xlsx (notes.xlsx)');
  await expect(dialog.getByTestId('import-apply')).toHaveCount(0);
});

test('отбор листа по региону оставляет только выбранный регион', async ({ page }) => {
  await signIn(page, '/gsk');
  await expect(row(page, 'Ахметов Ерлан')).toBeVisible();
  await page.getByTestId('filters-open').click();
  await page.getByRole('menuitem', { name: /^Регион/ }).click();
  await page.getByRole('menuitemradio', { name: 'Астана', exact: true }).or(page.getByRole('menuitem', { name: 'Астана', exact: true })).click();
  await expect(row(page, 'Сулейменов Азамат')).toBeVisible();
  await expect(row(page, 'Ахметов Ерлан')).toHaveCount(0);
  const regions = await page.locator('[data-testid="rating-row"] td:nth-child(5)').allInnerTexts();
  expect(regions.length).toBeGreaterThan(0);
  expect(new Set(regions.map((r) => r.trim()))).toEqual(new Set(['Астана']));
  await page.screenshot({ path: SHOTS + 'region-filter.png' });
  // Файл Excel берёт тот же отбор.
  await page.getByTestId('rating-more').click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rating-export').click()]);
  const col = xlsxColumn(readFileSync((await file.path())!), 'E');
  expect(col[0]).toBe('Регион');
  expect(new Set(col.slice(1))).toEqual(new Set(['Астана']));
});

test('отбор листа по стране: Казахстан оставляет казахстанские регионы, страна без спортсменов — пусто', async ({ page }) => {
  await signIn(page, '/gsk');
  await expect(row(page, 'Ахметов Ерлан')).toBeVisible();
  await page.getByTestId('filters-open').click();
  await page.getByRole('menuitem', { name: /^Страна/ }).click();
  await page.getByRole('menuitemradio', { name: 'Казахстан', exact: true }).or(page.getByRole('menuitem', { name: 'Казахстан', exact: true })).click();
  await expect(row(page, 'Ахметов Ерлан')).toBeVisible();
  const regions = await page.locator('[data-testid="rating-row"] td:nth-child(5)').allInnerTexts();
  expect(regions.length).toBeGreaterThan(0);
  // Показательный лист — только казахстанские регионы; «Китай» в нём не встречается.
  for (const r of regions) expect(r.trim()).toMatch(/^(Астана|Алматы|Шымкент|.+ область)$/);
  await page.screenshot({ path: SHOTS + 'country-filter.png' });
  await page.getByTestId('filters-open').click();
  await page.getByRole('menuitem', { name: /^Страна/ }).click();
  await page.getByRole('menuitemradio', { name: 'Китай', exact: true }).or(page.getByRole('menuitem', { name: 'Китай', exact: true })).click();
  await expect(page.getByTestId('table-empty')).toBeVisible();
});

test('личные данные: регион и дата рождения правятся, правка — строкой истории; история — файлом Excel', async ({ page }) => {
  await signIn(page, '/gsk');
  const [ivan] = (await listed(page, IVAN)).results;
  await page.goto('/gsk/rating/' + ivan.user_id);
  await expect(page.getByTestId('player-card')).toBeVisible();

  await page.getByTestId('card-more').click();
  await page.getByTestId('athlete-edit-open').click();
  const dialog = page.getByTestId('athlete-edit-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('athlete-edit-submit')).toBeDisabled();
  await dialog.getByLabel('Дата рождения').fill('2009-05-01');
  await dialog.getByRole('button', { name: /Регион/ }).click();
  await page.getByRole('option', { name: 'Шымкент', exact: true }).click();
  await page.screenshot({ path: SHOTS + 'athlete-edit.png' });
  await dialog.getByTestId('athlete-edit-submit').click();
  await expect(dialog).toHaveCount(0);

  const details = page.locator('[data-testid="card-history-row"][data-kind="details"]');
  await expect(details).toHaveCount(1);
  await expect(details).toContainText('Дата рождения: 12.03.2008 → 01.05.2009; Регион: Астана → Шымкент');
  const card = (await (await page.request.get('/api/rating/' + ivan.user_id + '/')).json()) as { profile: { region: string; birth_date: string; birth_year: number; value: string } };
  expect([card.profile.region, card.profile.birth_date, card.profile.birth_year, card.profile.value]).toEqual(['Шымкент', '2009-05-01', 2009, '12.50']);
  await page.screenshot({ path: SHOTS + 'card-details-row.png' });

  // История карточки — файлом: колонки таблицы, строки — те же записи.
  await page.getByTestId('card-more').click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('card-export').click()]);
  expect(file.suggestedFilename()).toMatch(/^\[e2e\] Импортов Иван — история рейтинга \d{4}-\d{2}-\d{2}\.xlsx$/);
  const buf = readFileSync((await file.path())!);
  expect(xlsxColumn(buf, 'B')).toEqual(['Турнир или основание', 'Изменены личные данные', 'Стартовое значение']);
  expect(xlsxColumn(buf, 'G')).toEqual(['После', '12.5', '12.5']);
  expect(xlsxColumn(buf, 'L')[1]).toBe('Дата рождения: 12.03.2008 → 01.05.2009; Регион: Астана → Шымкент');
});

test('турнир: изменения рейтинга файлом и возрастные категории после заведения', async ({ page }) => {
  await signIn(page, '/gsk');
  const protocols = (await (await page.request.get('/api/rating/protocols/')).json()) as { id: string; name: string; applied: boolean; participants: unknown[] }[];
  const champ = protocols.find((p) => p.name === '[demo] Чемпионат Республики Казахстан')!;
  expect(champ.applied).toBe(true);

  await page.goto('/gsk/tournaments/' + champ.id + '/info');
  await expect(page.getByTestId('gsk-tournament-bar')).toBeVisible();
  await page.screenshot({ path: SHOTS + 'tournament-bar.png' });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('protocol-export').click()]);
  expect(file.suggestedFilename()).toMatch(/^\[demo\] Чемпионат Республики Казахстан — изменения рейтинга .*\.xlsx$/);
  const buf = readFileSync((await file.path())!);
  const names = xlsxColumn(buf, 'B');
  expect(names[0]).toBe('Фамилия Имя Отчество');
  expect(names.length - 1).toBe(champ.participants.length);
  expect(names).toContain('АХМЕТОВ Ерлан');
  // Сильнейший прирост — первым: колонка «Изменение» по убыванию.
  const changes = xlsxColumn(buf, 'G').slice(1).map(Number);
  expect(changes).toEqual([...changes].sort((a, b) => b - a));

  // Учтённый турнир из сетки: условия допуска закрыты — отказ сервера виден в окне. Категории — строкой в
  // «Параметрах», страница «Участники и место» ✳ (01.12.2026).
  const ages = page.locator('[data-testid="params-page"][data-page="players"]');
  await ages.click();
  await page.getByTestId('age-categories-open').click();
  await page.getByTestId('age-category-add').click();
  await page.getByTestId('age-categories-save').click();
  await expect(page.getByTestId('age-categories-dialog').getByTestId('chairman-error')).toHaveText('Заявки уже поданы — условия допуска не меняются.');
  await page.keyboard.press('Escape');

  // Турнир без участников — категории правятся и сохраняются.
  const made = await page.request.post('/api/rating/protocols/', { data: { name: '[e2e] Возрастные категории', level: 'republic', games_to_win: 3, age_categories: [] } });
  expect(made.status(), await made.text()).toBe(201);
  const { id } = (await made.json()) as { id: string };
  await page.goto('/gsk/tournaments/' + id + '/info');
  await ages.click();
  await expect(page.getByTestId('age-categories-summary')).toHaveText('Без ограничений');
  await page.getByTestId('age-categories-open').click();
  const dialog = page.getByTestId('age-categories-dialog');
  await dialog.getByTestId('age-category-add').click();
  const first = dialog.getByTestId('age-category-row').first();
  await first.getByLabel('Название').fill('2009 г.р. и моложе');
  await first.getByLabel('Дата рождения от').fill('2009-01-01');
  await dialog.getByTestId('age-category-add').click();
  const second = dialog.getByTestId('age-category-row').nth(1);
  await second.getByLabel('Дата рождения от').fill('1977-01-01');
  await second.getByLabel('Дата рождения до').fill('1986-12-31');
  // «от» позже «до» — сохранить нельзя.
  await second.getByLabel('Дата рождения до').fill('1970-01-01');
  await expect(dialog.getByTestId('age-categories-save')).toBeDisabled();
  await second.getByLabel('Дата рождения до').fill('1986-12-31');
  await page.screenshot({ path: SHOTS + 'age-categories.png' });
  await dialog.getByTestId('age-categories-save').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('age-categories-summary')).toHaveText('2009 г.р. и моложе, 01.01.1977 — 31.12.1986');
  const saved = (await (await page.request.get('/api/rating/protocols/' + id + '/')).json()) as { age_categories: { name: string; born_from: string; born_to: string }[] };
  expect(saved.age_categories.map((c) => [c.name, c.born_from])).toEqual([
    ['2009 г.р. и моложе', '2009-01-01'],
    ['01.01.1977 — 31.12.1986', '1977-01-01'],
  ]);
  // Открыли заново — строки сохранённого списка; убрали одну — осталась одна.
  await page.getByTestId('age-categories-open').click();
  await expect(dialog.getByTestId('age-category-row')).toHaveCount(2);
  await dialog.getByTestId('age-category-remove').first().click();
  await dialog.getByTestId('age-categories-save').click();
  await expect(page.getByTestId('age-categories-summary')).toHaveText('01.01.1977 — 31.12.1986');
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('загрузка и отбор по региону — в панели настроек таблицы', async ({ page }) => {
    await signIn(page, '/gsk');
    await page.getByTestId('table-tools-open').click();
    const sheet = page.getByTestId('table-tools');
    await sheet.getByText('Загрузить из Excel').click();
    await expect(sheet.getByTestId('import-pick')).toBeVisible();
    await expect(sheet.getByTestId('import-check')).toBeDisabled();
    await page.screenshot({ path: SHOTS + 'phone-import.png' });
    await sheet.getByTestId('table-tools-back').click();
    await sheet.getByText('Фильтры').click();
    await sheet.getByRole('radiogroup', { name: 'Регион' }).getByRole('radio', { name: 'Астана', exact: true }).click();
    await page.screenshot({ path: SHOTS + 'phone-region.png' });
    await page.getByTestId('table-tools').getByRole('button', { name: 'Готово' }).click();
    await expect(row(page, 'Сулейменов Азамат')).toBeVisible();
    await expect(row(page, 'Ахметов Ерлан')).toHaveCount(0);
  });
});
