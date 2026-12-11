import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const urlParam = request.nextUrl.searchParams.get('url');
  if (!urlParam) {
    return NextResponse.json({ error: 'Missing stream URL parameter' }, { status: 400 });
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(urlParam);
  } catch {
    return NextResponse.json({ error: 'Invalid stream URL format' }, { status: 400 });
  }

  // Allow streaming from official Garut domains, Shinobi, or any http/https stream
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return NextResponse.json({ error: 'Unsupported protocol' }, { status: 400 });
  }

  try {
    const upstreamRes = await fetch(targetUrl.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Referer': 'https://www.garutkab.go.id/',
        'Origin': 'https://www.garutkab.go.id',
        ...Object.fromEntries(
          Array.from(request.headers.entries()).filter(([key]) =>
            ['range', 'accept', 'accept-language'].includes(key.toLowerCase())
          )
        ),
      },
      cache: 'no-store',
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return NextResponse.json(
        { error: `Upstream stream error: ${upstreamRes.status} ${upstreamRes.statusText}` },
        { status: upstreamRes.status }
      );
    }

    const headers = new Headers();
    const contentType = upstreamRes.headers.get('content-type') || 'video/mp4';
    headers.set('Content-Type', contentType);

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) {
      headers.set('Content-Length', contentLength);
    }
    const acceptRanges = upstreamRes.headers.get('accept-ranges');
    if (acceptRanges) {
      headers.set('Accept-Ranges', acceptRanges);
    }
    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange) {
      headers.set('Content-Range', contentRange);
    }

    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');

    const status = upstreamRes.status === 206 ? 206 : 200;

    return new NextResponse(upstreamRes.body, {
      status,
      headers,
    });
  } catch (error) {
    console.error('[cctv-proxy] stream fetch error:', error);
    return NextResponse.json({ error: 'Failed to proxy CCTV stream' }, { status: 502 });
  }
}
