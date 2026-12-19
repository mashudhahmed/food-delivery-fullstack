import { test, expect } from '@playwright/test';

test.describe('Checkout Payment Methods UI', () => {
  test('renders Cash, Card, and MFS with bKash, Nagad, Rocket, and Upay sub-options', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const cartPayload = {
        state: {
          items: [
            {
              id: 'menu-1',
              restaurantId: 'rest-1',
              restaurantName: 'Spice Garden',
              name: 'Chicken Biryani',
              price: 320,
              quantity: 1,
              isAvailable: true,
            },
          ],
        },
        version: 0,
      };
      window.localStorage.setItem('cart-storage', JSON.stringify(cartPayload));
    });

    await page.goto('/checkout');

    // 3 top-level payment options
    await expect(page.getByText('Cash on Delivery')).toBeVisible();
    await expect(page.getByText('Credit / Debit Card')).toBeVisible();
    await expect(page.getByText('MFS Wallet')).toBeVisible();

    // Selecting Card shows card fields
    await page.getByRole('button', { name: /Credit \/ Debit Card/i }).click();
    await expect(page.getByPlaceholder('4111 2222 3333 4444')).toBeVisible();
    await expect(page.getByPlaceholder('JOHN DOE')).toBeVisible();

    // Selecting MFS Wallet shows bKash, Nagad, Rocket, Upay
    await page.getByRole('button', { name: /MFS Wallet/i }).click();
    await expect(page.getByRole('button', { name: 'bKash', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nagad', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rocket', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upay', exact: true })).toBeVisible();

    // Switching MFS provider updates account label
    await page.getByRole('button', { name: 'Nagad', exact: true }).click();
    await expect(page.getByText('Nagad Account Number')).toBeVisible();
  });
});
