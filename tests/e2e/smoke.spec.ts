import { expect, test } from '@playwright/test';

const routes = [
  '/',
  '/login',
  '/pengaduan',
  '/sipeka',
  '/spms',
  '/whatsapp',
  '/spms/pengaturan',
];

for (const route of routes) {
  test(`halaman ${route} dapat dimuat tanpa error fatal`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });

    expect(
      response?.status() ?? 0,
      `HTTP status untuk ${route}`,
    ).toBeLessThan(500);

    await expect(page.locator('body')).not.toBeEmpty();
    await page.waitForTimeout(500);

    expect(pageErrors, `JavaScript page errors pada ${route}`).toEqual([]);
  });

  test(`halaman ${route} tidak memiliki overflow horizontal pada viewport`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));

    expect(
      Math.max(dimensions.document, dimensions.body),
      `Lebar konten melebihi viewport pada ${route}: ${JSON.stringify(dimensions)}`,
    ).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
}
