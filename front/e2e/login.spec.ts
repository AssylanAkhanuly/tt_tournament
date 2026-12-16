import { expect, test, type Page } from '@playwright/test';

import { E2E_GSK } from './global-setup';

/* Вход председателя ГСК и его правки рейтинга — сквозная проверка.

   Экраны собраны по макетам Storybook: вход — Э0.1, гость — шапка публичного
   сайта (Э0.4), председатель — оболочка роли, правки — диалогами с основанием.
   Утверждения конкретные: не «кнопка есть», а что после неявки рейтинг упал
   ровно на 0,20 и в истории появилась строка с тем самым основанием. Учётка
   заводится в `global-setup`. */

const строка = (page: Page, имя: string) =>
  page.locator(`[data-testid="rating-row"][data-player="${имя}"], [data-testid="rating-card"][data-player="${имя}"]`);

// Текущий рейтинг — карточка показателя «Рейтинг» профиля ✳ (24.11.2026).
const текущий = (page: Page) => page.getByTestId('kpi-rating');

async function войти(page: Page, next = '/gsk') {
  await page.goto('/login?next=' + encodeURIComponent(next));
  await page.getByLabel('Эл. почта').fill(E2E_GSK.email);
  await page.getByLabel('Пароль').fill(E2E_GSK.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL((url) => url.pathname === next);
  // Оболочка роли: карточка человека снизу бокового меню.
  await expect(page.getByTestId('side-person')).toContainText('Председатель ГСК (проверки)');
}

/** Публичный лист `/rating` — страница сайта для всех; председатель правит из кабинета `/gsk` ✳ 04.12.2026. */
async function карточка(page: Page, имя: string, list = '/rating') {
  await page.goto(list);
  await page.getByPlaceholder('Фамилия или регион').fill(имя);
  await строка(page, имя).click();
  await page.waitForURL(/\/rating\/[0-9a-f-]{36}$/);
  await expect(page.locator('h1')).toHaveText(имя);
}

test('гость видит шапку сайта с «Войти» и не видит правок на карточке', async ({ page }) => {
  await карточка(page, 'Ким Виктор');
  await expect(page.getByTestId('landing-login')).toBeVisible();
  await expect(page.getByTestId('side-person')).toHaveCount(0);
  await expect(page.getByTestId('correction-open')).toHaveCount(0);
});

test('неверный пароль не пускает и говорит об этом', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(E2E_GSK.email);
  await page.getByLabel('Пароль').fill('не-тот-пароль');
  await page.getByRole('button', { name: 'Войти' }).click();

  await expect(page.getByTestId('login-error')).toHaveText('Неверная почта или пароль');
  await expect(page).toHaveURL(/\/login/);
});

test('у председателя на карточке одна кнопка — «Редактировать»; без основания не сохранить', async ({ page }) => {
  await войти(page);
  // Сайт и вошедшему — сайт ✳ 04.12.2026: публичная карточка без правки и без оболочки кабинета.
  await карточка(page, 'Оралбек Дана');
  await expect(page.getByTestId('site-top-strip')).toBeVisible();
  await expect(page.getByTestId('correction-open')).toHaveCount(0);
  await expect(page.getByTestId('side-person')).toHaveCount(0);
  await карточка(page, 'Оралбек Дана', '/gsk');
  await expect(page).toHaveURL(/\/gsk\/rating\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('correction-open')).toHaveText(/Редактировать/);
  await expect(page.getByTestId('noshow-open')).toHaveCount(0);
  await expect(page.getByTestId('merge-open')).toHaveCount(0);

  await page.getByTestId('correction-open').click();
  // Поле одно и уже с текущим значением; пока оно то же — сохранять нечего.
  const поле = page.getByTestId('correction-value');
  await expect(поле).toHaveValue((await текущий(page).textContent())!.match(/\d+,\d\d/)![0]);
  await expect(page.getByTestId('correction-submit')).toBeDisabled();
  // «+» — шаг 0,01; без основания всё равно не сохранить.
  await page.getByRole('button', { name: 'Увеличить рейтинг' }).click();
  await expect(page.getByTestId('correction-submit')).toBeDisabled();
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByTestId('correction-dialog')).toHaveCount(0);
});

test('председатель исправляет значение: оно становится ровно введённым', async ({ page }) => {
  await войти(page);
  await карточка(page, 'Нурланов Данияр', '/gsk');

  await page.getByTestId('correction-open').click();
  await page.getByTestId('correction-value').fill('33,50');
  await page.getByTestId('correction-reason').fill('Опечатка при переносе прежнего рейтинга');
  await page.getByTestId('correction-submit').click();

  await expect(page.getByTestId('chairman-result')).toContainText('→ 33,50');
  await expect(текущий(page)).toContainText('33,50');
  // п. 21.6: прежние записи остаются, исправление — отдельной строкой.
  await expect(
    page.getByTestId('card-history-row').filter({ hasText: 'Опечатка при переносе' }),
  ).toBeVisible();
});

test('разделы бокового меню переводят между экранами председателя', async ({ page }) => {
  await войти(page);
  // Рейтинг-лист у председателя — на всю рабочую область, как таблица турниров.
  await expect(page.locator('[data-testid="rating-row"]').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/rating/gsk-list.png' });
  await page.getByRole('button', { name: 'Календарь', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/gsk/calendar');
  // Раздела «Турниры» у председателя нет ✳ (28.10.2026), старый адрес ведёт в календарь.
  await expect(page.getByRole('button', { name: 'Турниры', exact: true })).toHaveCount(0);
  await page.goto('/rating/tournaments');
  await page.waitForURL((url) => url.pathname === '/gsk/calendar');
});

/* Корень больше не ведёт на вход ✳ (30.11.2026): там главная сайта, вход — кнопкой в шапке (`e2e/landing.spec.ts`). */

/* Выбор аккаунта ✳ (11.09.2026): вместо «Вы вошли как …» и «Продолжить» —
   карточка открытой сессии; клик по ней входит. */
test('вошедший на странице входа видит карточку аккаунта и входит по клику', async ({ page }) => {
  await войти(page);
  await page.goto('/login?next=/gsk/calendar');
  const карточка = page.locator('[data-testid="account-card"][data-account="' + E2E_GSK.email + '"]');
  await expect(карточка).toContainText('Председатель ГСК (проверки)');
  await expect(page.getByRole('button', { name: 'Продолжить' })).toHaveCount(0);
  await expect(page.getByText('Вы вошли как')).toHaveCount(0);

  await карточка.click();
  await page.waitForURL((url) => url.pathname === '/gsk/calendar');
});

test('выход из карточки человека возвращает гостя', async ({ page }) => {
  await войти(page);
  await page.getByTestId('side-person').click();
  await page.getByRole('menuitem', { name: 'Выйти' }).click();
  // Кабинет `/gsk` гостю закрыт ✳ (24.11.2026) — уводит на вход, как остальные кабинеты.
  await page.waitForURL((url) => url.pathname === '/login');
  await expect(page.getByTestId('side-person')).toHaveCount(0);
  // Публичный лист гостю открыт — шапка сайта с «Войти».
  await page.goto('/rating');
  await expect(page.getByTestId('landing-login')).toBeVisible();
});
