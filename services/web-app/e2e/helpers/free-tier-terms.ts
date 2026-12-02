import type { Page } from '@playwright/test';

export function freeTierTermsCheckbox(page: Page) {
  return page.getByRole('checkbox', {
    name: /I have read and agree to the Terms of Service/i,
  });
}

export async function agreeToFreeTierTerms(page: Page) {
  await freeTierTermsCheckbox(page).check();
}
