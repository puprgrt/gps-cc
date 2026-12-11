import { NextRequest, NextResponse } from 'next/server';
import { handlers } from '@/auth';
import { authRequestOriginStorage, extractActiveRequestOrigin } from '@/lib/authOriginContext';

export async function GET(req: NextRequest) {
  try {
    const activeOrigin = extractActiveRequestOrigin(req.headers, req.url);
    if (activeOrigin) {
      return await authRequestOriginStorage.run(activeOrigin, () => handlers.GET(req));
    }
    return await handlers.GET(req);
  } catch (error) {
    console.error('[auth][GET] unexpected handler error:', error);
    if (req.nextUrl.pathname.endsWith('/session')) {
      return NextResponse.json(null, { status: 200 });
    }
    return NextResponse.json({ error: 'Authentication service unavailable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const activeOrigin = extractActiveRequestOrigin(req.headers, req.url);
    if (activeOrigin) {
      return await authRequestOriginStorage.run(activeOrigin, () => handlers.POST(req));
    }
    return await handlers.POST(req);
  } catch (error) {
    console.error('[auth][POST] unexpected handler error:', error);
    return NextResponse.json({ error: 'Authentication action failed' }, { status: 500 });
  }
}
