import { test, expect } from '@playwright/test';

test.describe('QuickBite Public & Auth Smoke Tests', () => {
  test('homepage loads without uncaught page errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveTitle(/QuickBite/i);
    await expect(page.getByText('QuickBite').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('clicking Log in in navbar opens AuthModal with email and password inputs', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /log in|sign in/i }).first().click();
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('protected portal routes redirect unauthenticated users away', async ({ page }) => {
    await page.goto('/agent/schedule');
    await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/login', {
      timeout: 10000,
    });
    expect(['/', '/login']).toContain(new URL(page.url()).pathname);
  });
});
