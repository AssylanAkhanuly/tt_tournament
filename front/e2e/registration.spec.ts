import { expect, test, type Browser, type Page } from '@playwright/test';

import { E2E_TECHNICIAN } from './global-setup';
import { DOCUMENT } from './signup';

/* Регистрация спортсмена с документом ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена», flows/26): спортсмен входит
   сразу с пометкой «не подтверждён», технический специалист возвращает с замечанием, спортсмен исправляет, специалист
   подтверждает — пометка уходит. */

const DIR = 'test-results/registration/';
test.describe.configure({ timeout: 120_000 });

const fresh = async (browser: Browser) => (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Эл. почта').fill(who.email);
  await page.getByLabel('Пароль').fill(who.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.waitForURL('**/technician');
}

async function openCard(page: Page, name: string) {
  await page.goto('/technician');
  await page.getByTestId('registrations-search').fill(name);
  await page.locator(`[data-testid="registration-row"][data-name="${name}"]`).click();
  await expect(page.getByTestId('registration-card')).toBeVisible();
}

test('спортсмен регистрируется, исправляет возвращённое, технический специалист подтверждает', async ({ browser }) => {
  const stamp = Date.now();
  const name = `[e2e] Документов ${stamp}`;
  const player = await fresh(browser);
  await player.goto('/register');
  const submit = player.getByTestId('register-submit');
  await expect(submit).toBeDisabled();
  await player.getByLabel('Фамилия, имя, отчество').fill(name);
  await player.getByTestId('register-birth').getByRole('spinbutton').first().click();
  await player.keyboard.type('14032008');
  await player.getByTestId('register-sex').click();
  await player.getByRole('option', { name: 'Женский', exact: true }).click();
  await player.getByTestId('register-region').fill('Караганд');
  await player.getByRole('option', { name: 'Карагандинская область', exact: true }).click();
  await submit.click();

  // Не документ, а переименованный текст: отказ возвращает на шаг «Документ».
  await expect(submit).toBeDisabled();
  await player.getByTestId('identity-input').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('text') });
  await submit.click();
  await player.getByLabel('Эл. почта').fill(`e2e-doc-${stamp}@fnt.kz`);
  await player.getByLabel('Пароль', { exact: true }).fill('Athlete-2026!');
  await player.getByLabel('Пароль ещё раз').fill('Athlete-2026!');
  await player.getByTestId('register-consent').click();
  await expect(submit).toBeDisabled();
  await player.getByTestId('register-truthful').click();
  await submit.click();
  await expect(player.getByTestId('error-identity')).toHaveText('Нужен PDF, JPG или PNG.');
  await player.getByTestId('identity-input').setInputFiles(DOCUMENT);
  await expect(player.getByTestId('error-identity')).toHaveCount(0);
  await submit.click();
  await submit.click();

  await player.waitForURL('**/player/home');
  const notice = player.getByTestId('registration-notice');
  await expect(notice).toHaveText('Профиль не подтверждён');
  await player.screenshot({ path: DIR + 'unconfirmed.png' });

  const technician = await fresh(browser);
  await signIn(technician, E2E_TECHNICIAN);
  await openCard(technician, name);
  await expect(technician.getByTestId('registration-birth')).toHaveText('14.03.2008');
  await expect(technician.getByTestId('registration-region')).toHaveText('Карагандинская область');
  await technician.getByTestId('registration-ask').click();
  await expect(technician.getByTestId('registration-ask-send')).toBeDisabled();
  await technician.getByTestId('registration-ask-text').fill('Пол в документе другой');
  await technician.getByTestId('registration-ask-send').click();
  await expect(technician.getByTestId('registration-card')).toHaveCount(0);

  await player.goto('/player/home');
  await expect(notice).toHaveAttribute('data-status', 'changes');
  await notice.click();
  await expect(player.getByTestId('registration-comment')).toHaveText('Пол в документе другой');
  await player.getByTestId('register-sex').click();
  await player.getByRole('option', { name: 'Мужской', exact: true }).click();
  await expect(player.getByTestId('registration-resubmit')).toBeDisabled();
  await player.getByTestId('register-truthful').click();
  await player.getByTestId('registration-resubmit').click();
  await expect(player.getByTestId('my-registration')).toHaveAttribute('data-status', 'pending');

  await openCard(technician, name);
  await technician.screenshot({ path: DIR + 'card.png' });
  await technician.getByTestId('registration-confirm').click();
  await expect(technician.getByTestId('registration-card')).toHaveCount(0);

  await player.goto('/player/home');
  await expect(player.getByTestId('home-link')).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test('страница о защите данных открыта гостю и доступна с регистрации', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByTestId('privacy-link')).toHaveAttribute('href', '/privacy');
  await page.goto('/privacy');
  await expect(page.getByTestId('site-page-title')).toHaveText('Защита персональных данных');
});
