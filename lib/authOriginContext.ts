import { AsyncLocalStorage } from 'node:async_hooks';

export const authRequestOriginStorage = new AsyncLocalStorage<string>();

function sanitizeOriginCandidate(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.hostname === '0.0.0.0') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Extracts the active browser/proxy origin (protocol + host[:port]) from incoming HTTP headers.
 * Prevents hardcoded localhost/0.0.0.0 redirects when accessed via LAN IP, tunnel, or custom domain.
 */
export function extractActiveRequestOrigin(headers: Headers, fallbackUrl?: string): string | undefined {
  const originHeader = headers.get('origin');
  const forwardedHost = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = headers.get('host')?.split(',')[0]?.trim();
  const rawHost = forwardedHost || hostHeader;

  if (rawHost && !rawHost.startsWith('0.0.0.0')) {
    const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    let fallbackProto = 'http';
    if (fallbackUrl) {
      try {
        fallbackProto = new URL(fallbackUrl).protocol.replace(':', '');
      } catch {
        // Keep http fallback
      }
    }
    const originProto = originHeader ? sanitizeOriginCandidate(originHeader)?.split(':')[0] : null;
    const proto = forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : originProto || fallbackProto;

    const fromHost = sanitizeOriginCandidate(`${proto}://${rawHost}`);
    if (fromHost) return fromHost;
  }

  if (originHeader) {
    const fromOrigin = sanitizeOriginCandidate(originHeader);
    if (fromOrigin) return fromOrigin;
  }

  const refererHeader = headers.get('referer');
  if (refererHeader) {
    const fromReferer = sanitizeOriginCandidate(refererHeader);
    if (fromReferer) return fromReferer;
  }

  if (fallbackUrl) {
    return sanitizeOriginCandidate(fallbackUrl) ?? undefined;
  }

  return undefined;
}
