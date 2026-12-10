# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.ts >> halaman /spms/pengaturan tidak memiliki overflow horizontal pada viewport
- Location: tests\e2e\smoke.spec.ts:31:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3000/spms/pengaturan
Call log:
  - navigating to "http://127.0.0.1:3000/spms/pengaturan", waiting until "domcontentloaded"

```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | const routes = [
  4  |   '/',
  5  |   '/login',
  6  |   '/pengaduan',
  7  |   '/sipeka',
  8  |   '/spms',
  9  |   '/whatsapp',
  10 |   '/spms/pengaturan',
  11 | ];
  12 | 
  13 | for (const route of routes) {
  14 |   test(`halaman ${route} dapat dimuat tanpa error fatal`, async ({ page }) => {
  15 |     const pageErrors: string[] = [];
  16 |     page.on('pageerror', (error) => pageErrors.push(error.message));
  17 | 
  18 |     const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  19 | 
  20 |     expect(
  21 |       response?.status() ?? 0,
  22 |       `HTTP status untuk ${route}`,
  23 |     ).toBeLessThan(500);
  24 | 
  25 |     await expect(page.locator('body')).not.toBeEmpty();
  26 |     await page.waitForTimeout(500);
  27 | 
  28 |     expect(pageErrors, `JavaScript page errors pada ${route}`).toEqual([]);
  29 |   });
  30 | 
  31 |   test(`halaman ${route} tidak memiliki overflow horizontal pada viewport`, async ({ page }) => {
> 32 |     await page.goto(route, { waitUntil: 'domcontentloaded' });
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3000/spms/pengaturan
  33 |     await page.waitForTimeout(300);
  34 | 
  35 |     const dimensions = await page.evaluate(() => ({
  36 |       viewport: document.documentElement.clientWidth,
  37 |       document: document.documentElement.scrollWidth,
  38 |       body: document.body.scrollWidth,
  39 |     }));
  40 | 
  41 |     expect(
  42 |       Math.max(dimensions.document, dimensions.body),
  43 |       `Lebar konten melebihi viewport pada ${route}: ${JSON.stringify(dimensions)}`,
  44 |     ).toBeLessThanOrEqual(dimensions.viewport + 1);
  45 |   });
  46 | }
  47 | 
```