const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { TrustedLinkService } = require('./trustedLinkService');
const complaintService = require('./complaintService');
const cacheService = require('./cacheService');

function makeResponse({ status = 200, ok = true, headers = {}, body = '', arrayBufferData = null } = {}) {
  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }
  return {
    status,
    ok,
    headers: {
      get: (name) => normalizedHeaders[String(name).toLowerCase()] ?? null,
    },
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    arrayBuffer: async () => arrayBufferData || Buffer.from([]),
  };
}

describe('TrustedLinkService', () => {
  it('extracts unique URLs and strips trailing punctuation up to max limit', () => {
    const svc = new TrustedLinkService();
    const urls = svc.extractUrls(
      'Cek laporan ini https://www.tiktok.com/@warga/video/123, dan https://www.instagram.com/reel/abc123/. Juga https://www.tiktok.com/@warga/video/123'
    );
    assert.deepEqual(urls, [
      'https://www.tiktok.com/@warga/video/123',
      'https://www.instagram.com/reel/abc123/',
    ]);
  });

  it('rejects untrusted domains, localhost, private IPs, and embedded credentials (SSRF protection)', () => {
    const svc = new TrustedLinkService();
    assert.equal(svc.classifyTrustedUrl('http://localhost:3000/admin').valid, false);
    assert.equal(svc.classifyTrustedUrl('http://127.0.0.1/latest').valid, false);
    assert.equal(svc.classifyTrustedUrl('http://169.254.169.254/latest/meta-data/').valid, false);
    assert.equal(svc.classifyTrustedUrl('https://user:pass@www.tiktok.com/@a/video/1').valid, false);
    assert.equal(svc.classifyTrustedUrl('https://evil.example.com/reel/123').valid, false);
    assert.equal(svc.classifyTrustedUrl('ftp://www.tiktok.com/file').valid, false);

    const tik = svc.classifyTrustedUrl('https://vt.tiktok.com/ZSM12345/');
    assert.equal(tik.valid, true);
    assert.equal(tik.platform, 'TIKTOK');

    const ig = svc.classifyTrustedUrl('https://www.instagram.com/reel/DGTLoJDybTN/');
    assert.equal(ig.valid, true);
    assert.equal(ig.platform, 'INSTAGRAM');
  });

  it('resolves TikTok shortlinks safely and extracts caption + thumbnail via oEmbed', async () => {
    const fakeThumb = Uint8Array.from([137, 80, 78, 71]).buffer;
    const svc = new TrustedLinkService({
      fetchFn: async (url) => {
        if (url === 'https://vt.tiktok.com/ZSM999/') {
          return makeResponse({
            status: 302,
            ok: false,
            headers: { location: 'https://www.tiktok.com/@infogarut/video/745000111222' },
          });
        }
        if (url === 'https://www.tiktok.com/@infogarut/video/745000111222') {
          return makeResponse({
            status: 200,
            ok: true,
            headers: { 'content-type': 'text/html' },
            body: '<html><head><title>TikTok</title></head><body></body></html>',
          });
        }
        if (url.startsWith('https://www.tiktok.com/oembed?url=')) {
          return makeResponse({
            status: 200,
            ok: true,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              title: 'Jalan berlubang parah di Jl. Raya Samarang Kecamatan Samarang Garut membahayakan pengendara',
              author_name: 'Info Warga Garut',
              author_url: 'https://www.tiktok.com/@infogarut',
              thumbnail_url: 'https://p16-sign-sg.tiktokcdn.com/obj/thumb.jpg',
            }),
          });
        }
        if (url === 'https://p16-sign-sg.tiktokcdn.com/obj/thumb.jpg') {
          return makeResponse({
            status: 200,
            ok: true,
            headers: { 'content-type': 'image/jpeg', 'content-length': '4' },
            arrayBufferData: fakeThumb,
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    const outcome = await svc.inspectLinksInText('Tolong cek laporan warga ini https://vt.tiktok.com/ZSM999/');
    assert.equal(outcome.summary.hasLinks, true);
    assert.equal(outcome.summary.checkedCount, 1);
    assert.equal(outcome.summary.verifiedCount, 1);
    assert.equal(outcome.summary.links[0].status, 'VERIFIED');
    assert.equal(outcome.summary.links[0].method, 'OEMBED');
    assert.equal(outcome.summary.links[0].authorHandle, '@infogarut');
    assert.match(outcome.summary.links[0].caption, /Jalan berlubang parah di Jl\. Raya Samarang/);
    assert.ok(outcome.previewMedia);
    assert.equal(outcome.previewMedia.mimetype, 'image/jpeg');
    assert.match(outcome.promptContext, /UNTRUSTED EXTERNAL DATA/);
  });

  it('blocks redirect from TikTok/Instagram to untrusted external host', async () => {
    const svc = new TrustedLinkService({
      fetchFn: async (url) => {
        if (url === 'https://vt.tiktok.com/ZSMevil/') {
          return makeResponse({
            status: 302,
            ok: false,
            headers: { location: 'http://127.0.0.1:8080/internal-secret' },
          });
        }
        throw new Error(`Should never reach ${url}`);
      },
    });

    const outcome = await svc.inspectLinksInText('https://vt.tiktok.com/ZSMevil/');
    assert.equal(outcome.summary.checkedCount, 1);
    assert.equal(outcome.summary.verifiedCount, 0);
    assert.equal(outcome.summary.links[0].status, 'FAILED');
    assert.match(outcome.summary.links[0].reason, /domain tidak tepercaya/i);
  });

  it('parses public Instagram OpenGraph caption and author cleanly', async () => {
    const svc = new TrustedLinkService({
      fetchFn: async (url) => {
        if (url === 'https://www.instagram.com/reel/DGTLoJDybTN/') {
          return makeResponse({
            status: 200,
            ok: true,
            headers: { 'content-type': 'text/html; charset=utf-8' },
            body: `
              <html>
                <head>
                  <meta property="og:title" content="Garut Update on Instagram: &quot;Drainase mampet menyebabkan banjir di Desa Sukagalih Tarogong Kidul&quot;" />
                  <meta property="og:description" content="120 likes, 8 comments - garut_update on December 9, 2026: &quot;Drainase mampet menyebabkan banjir di Desa Sukagalih Tarogong Kidul&quot;" />
                  <meta property="og:image" content="https://scontent.cdninstagram.com/v/preview.jpg" />
                </head>
              </html>
            `,
          });
        }
        return makeResponse({ status: 404, ok: false });
      },
    });

    const outcome = await svc.inspectLinksInText('https://www.instagram.com/reel/DGTLoJDybTN/', {
      fetchPreviewMedia: false,
    });
    assert.equal(outcome.summary.verifiedCount, 1);
    const link = outcome.summary.links[0];
    assert.equal(link.platform, 'INSTAGRAM');
    assert.equal(link.status, 'VERIFIED');
    assert.equal(link.authorHandle, '@garut_update');
    assert.match(link.caption, /Drainase mampet menyebabkan banjir di Desa Sukagalih Tarogong Kidul/);
  });

  it('detects Instagram login wall instead of fabricating content', async () => {
    const svc = new TrustedLinkService({
      fetchFn: async () =>
        makeResponse({
          status: 200,
          ok: true,
          headers: { 'content-type': 'text/html' },
          body: `
            <html>
              <head>
                <title>Login • Instagram</title>
                <meta property="og:title" content="Instagram" />
                <meta name="description" content="Create an account or log in to Instagram - Share what you're into with the people who get you." />
              </head>
            </html>
          `,
        }),
    });

    const outcome = await svc.inspectLinksInText('https://www.instagram.com/reel/PRIVATE123/', {
      fetchPreviewMedia: false,
    });
    assert.equal(outcome.summary.checkedCount, 1);
    assert.equal(outcome.summary.verifiedCount, 0);
    assert.equal(outcome.summary.links[0].status, 'BLOCKED');
  });
});

describe('CacheService URL bypass & ComplaintService link extraction', () => {
  it('bypasses FAQ cache when message contains a URL', () => {
    const res = cacheService.get('https://www.instagram.com/reel/dgtlojdybtnjplxmwz6b2vrdwxsngpwag');
    assert.equal(res.hit, false);
  });

  it('extracts complaint metadata and sourceLinks from verified TikTok/Instagram link report', () => {
    const replyText = [
      '*📋 Ringkasan Laporan Pengaduan:*',
      '- *Pelapor:* Warga Garut',
      '- *Lokasi:* Jl. Raya Samarang, Kecamatan Samarang',
      '- *Jenis Permasalahan:* Jalan berlubang parah membahayakan pengendara',
      '- *Kategori Bidang:* Bina Marga',
      '- *Tingkat Prioritas:* Tinggi',
      '*Langkah Penanganan:* Laporan diteruskan ke Unit Reaksi Cepat Bina Marga.',
    ].join('\n');

    const extracted = complaintService.extractComplaintFromBotReply(
      replyText,
      'Tolong cek link tiktok ini https://vt.tiktok.com/ZSM999/',
      {
        name: 'Warga Garut',
        linkVerification: {
          hasLinks: true,
          checkedCount: 1,
          verifiedCount: 1,
          untrustedLinks: [],
          links: [
            {
              url: 'https://vt.tiktok.com/ZSM999/',
              resolvedUrl: 'https://www.tiktok.com/@infogarut/video/745000111222',
              platform: 'TIKTOK',
              hostname: 'vt.tiktok.com',
              status: 'VERIFIED',
              method: 'OEMBED',
              trustLevel: 'TRUSTED_DOMAIN',
              authorHandle: '@infogarut',
              caption: 'Jalan berlubang parah di Jl. Raya Samarang Kecamatan Samarang Garut',
            },
          ],
        },
      },
      { primaryBidang: 'BINA_MARGA', intent: 'PENGADUAN', prioritas: 'TINGGI' }
    );

    assert.ok(extracted);
    assert.equal(extracted.bidang, 'BINA_MARGA');
    assert.equal(extracted.kecamatan, 'Samarang');
    assert.equal(extracted.sourceLinks.length, 1);
    assert.equal(extracted.sourceLinks[0].platform, 'TIKTOK');
    assert.match(extracted.deskripsi, /Jalan berlubang parah/);
  });
});
