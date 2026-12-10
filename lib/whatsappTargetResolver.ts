import fs from 'fs';
import path from 'path';

export interface ResolvedWhatsAppTarget {
  originalConversationId: string;
  targetJid: string;
  resolvedPhone: string | null;
  wasLidResolved: boolean;
}

function getDefaultAuthDir(): string {
  const configured = (process.env.BAILEYS_SESSION_PATH || './baileys_auth_garut').trim();
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  if (fs.existsSync(resolved)) {
    return resolved;
  }
  const localFallback = path.resolve(process.cwd(), 'baileys_auth_garut');
  return fs.existsSync(localFallback) ? localFallback : resolved;
}

function normalizeIndonesianDigits(rawDigits: string): string {
  let digits = rawDigits.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  return digits;
}

function lookupLidReversePhone(lidDigits: string, authDir: string): string | null {
  const safeDigits = lidDigits.replace(/\D/g, '');
  if (!safeDigits) return null;

  try {
    const filePath = path.join(authDir, `lid-mapping-${safeDigits}_reverse.json`);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    const parsed = JSON.parse(raw);
    const phoneDigits = normalizeIndonesianDigits(String(parsed || ''));
    return phoneDigits.length >= 9 ? phoneDigits : null;
  } catch {
    return null;
  }
}

/**
 * Resolve a Web conversationId or phone/JID into a deliverable WhatsApp JID
 * without modifying the standalone Baileys WA server.
 * Handles WhatsApp v7 @lid JIDs by consulting Baileys' lid-mapping-*_reverse.json files.
 */
export function resolveWhatsAppTarget(
  rawInput: string,
  authDir = getDefaultAuthDir()
): ResolvedWhatsAppTarget {
  const trimmed = String(rawInput || '').trim();
  const originalConversationId = trimmed.startsWith('conv-') ? trimmed : `conv-${trimmed}`;
  const rawJid = trimmed.replace(/^conv-/, '').trim();

  if (rawJid.includes('@g.us')) {
    return {
      originalConversationId,
      targetJid: rawJid,
      resolvedPhone: null,
      wasLidResolved: false,
    };
  }

  const isExplicitLid = rawJid.endsWith('@lid');
  const rawLeft = rawJid.split('@')[0].replace(/\D/g, '');

  // Check LID reverse mapping when JID is @lid OR when stored digits (e.g. +62951419551751 from LID) match a reverse mapping
  if (isExplicitLid || rawLeft.length >= 13) {
    const mappedPhone = lookupLidReversePhone(rawLeft, authDir);
    if (mappedPhone) {
      return {
        originalConversationId,
        targetJid: `${mappedPhone}@s.whatsapp.net`,
        resolvedPhone: mappedPhone,
        wasLidResolved: true,
      };
    }
  }

  // Keep native @lid JID when reverse PN mapping does not exist yet
  if (isExplicitLid) {
    return {
      originalConversationId,
      targetJid: rawJid,
      resolvedPhone: null,
      wasLidResolved: false,
    };
  }

  const normalized = normalizeIndonesianDigits(rawLeft);
  return {
    originalConversationId,
    targetJid: normalized ? `${normalized}@s.whatsapp.net` : rawJid,
    resolvedPhone: normalized || null,
    wasLidResolved: false,
  };
}
