import { expect, test } from '@playwright/test';

const protectedPages = [
  '/',
  '/pengaduan',
  '/sipeka',
  '/whatsapp',
  '/spms/pengaturan',
];

for (const route of protectedPages) {
  test(`pengguna tanpa sesi diarahkan dari ${route} ke login`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/, { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'GPS-CC Portal' })).toBeVisible();
  });
}

const protectedApiEndpoints = [
  '/api/pengaduan',
  '/api/whatsapp/messages',
  '/api/v1/sipeka/permohonan',
];

for (const endpoint of protectedApiEndpoints) {
  test(`API ${endpoint} menolak request tanpa autentikasi`, async ({ request }) => {
    const response = await request.get(endpoint);
    expect(response.status(), `HTTP status untuk ${endpoint}`).toBe(401);
  });
}
