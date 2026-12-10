# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> API /api/v1/sipeka/permohonan menolak request tanpa autentikasi
- Location: tests\e2e\auth.spec.ts:26:3

# Error details

```
Error: apiRequestContext.get: connect ECONNREFUSED 127.0.0.1:3000
Call log:
  - → GET http://127.0.0.1:3000/api/v1/sipeka/permohonan
    - user-agent: Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Mobile Safari/537.36
    - accept: */*
    - accept-encoding: gzip,deflate,br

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
  13 |     await page.goto(route, { waitUntil: 'domcontentloaded' });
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
> 27 |     const response = await request.get(endpoint);
     |                                    ^ Error: apiRequestContext.get: connect ECONNREFUSED 127.0.0.1:3000
  28 |     expect(response.status(), `HTTP status untuk ${endpoint}`).toBe(401);
  29 |   });
  30 | }
  31 | 
```