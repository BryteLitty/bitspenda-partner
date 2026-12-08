// Playwright `test` for specs that send money or change security settings: the dashboard asks
// "Confirm it's you" before those requests, and this answers it with the mock API's code
// (123456) whenever it appears, so the specs can focus on their own flow.
// Specs that test the dialog itself call `page.removeLocatorHandler(stepUpDialog(page))`.
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export const STEP_UP_CODE = '123456';

export function stepUpDialog(page: Page) {
  return page.getByRole('dialog', { name: "Confirm it's you" });
}

async function answer(dialog: Locator) {
  await dialog.getByLabel('6-digit code from your authenticator app').fill(STEP_UP_CODE);
  await dialog.getByRole('button', { name: 'Confirm' }).click();
}

/**
 * Answers the confirm dialog that the last action opened and waits for it to close. Use when the
 * spec then checks the result by polling the mock API, which does not trigger the auto-answer.
 */
export async function answerStepUp(page: Page) {
  const dialog = stepUpDialog(page);
  await page.removeLocatorHandler(dialog);
  try {
    await answer(dialog);
    await expect(dialog).toBeHidden();
  } finally {
    await page.addLocatorHandler(dialog, answer);
  }
}

export const test = base.extend<{ autoConfirmStepUp: void }>({
  autoConfirmStepUp: [
    async ({ page }, use) => {
      await page.addLocatorHandler(stepUpDialog(page), answer);
      await use();
    },
    { auto: true },
  ],
});

export { expect };
