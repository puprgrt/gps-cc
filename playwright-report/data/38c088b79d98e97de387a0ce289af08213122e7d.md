# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> pengguna tanpa sesi diarahkan dari /spms/pengaturan ke login
- Location: tests\e2e\auth.spec.ts:12:3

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
  3  | const protectedPages = [
  4  |   '/',
  5  |   '/pengaduan',
  6  |   '/sipeka',
  7  |   '/whatsapp',
  8  |   '/spms/pengaturan',
  9  | ];
  10 | 
  11 | for (const route of protectedPages) {
  12 |   test(`pengguna tanpa sesi diarahkan dari ${route} ke login`, async ({ page }) => {
> 13 |     await page.goto(route, { waitUntil: 'domcontentloaded' });
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3000/spms/pengaturan
  14 |     await expect(page).toHaveURL(/\/login(?:\?.*)?$/, { timeout: 10_000 });
  15 |     await expect(page.getByRole('heading', { name: 'GPS-CC Portal' })).toBeVisible();
  16 |   });
  17 | }
  18 | 
  19 | const protectedApiEndpoints = [
  20 |   '/api/pengaduan',
  21 |   '/api/whatsapp/messages',
  22 |   '/api/v1/sipeka/permohonan',
  23 | ];
  24 | 
  25 | for (const endpoint of protectedApiEndpoints) {
  26 |   test(`API ${endpoint} menolak request tanpa autentikasi`, async ({ request }) => {
  27 |     const response = await request.get(endpoint);
  28 |     expect(response.status(), `HTTP status untuk ${endpoint}`).toBe(401);
  29 |   });
  30 | }
  31 | 
```