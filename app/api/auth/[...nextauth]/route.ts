import { NextRequest } from 'next/server';
import { handlers } from '@/auth';
import { authRequestOriginStorage, extractActiveRequestOrigin } from '@/lib/authOriginContext';

export function GET(req: NextRequest) {
  const activeOrigin = extractActiveRequestOrigin(req.headers, req.url);
  if (activeOrigin) {
    return authRequestOriginStorage.run(activeOrigin, () => handlers.GET(req));
  }
  return handlers.GET(req);
}

export function POST(req: NextRequest) {
  const activeOrigin = extractActiveRequestOrigin(req.headers, req.url);
  if (activeOrigin) {
    return authRequestOriginStorage.run(activeOrigin, () => handlers.POST(req));
  }
  return handlers.POST(req);
}
