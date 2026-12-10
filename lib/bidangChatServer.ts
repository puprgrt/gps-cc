import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { BIDANG_LIST_ORDER } from '@/constants/bidangCatalog';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';
import type {
  BidangPUPR,
  BidangOperatorAlertItem,
  BidangChatThread,
  BidangChatMessage,
  ComplaintTicket,
} from '@/domain/models';

const DATA_DIR = path.join(process.cwd(), 'server/data');
const RELAY_SESSIONS_PATH = path.join(DATA_DIR, 'operator_relay_sessions.json');
const COMPLAINTS_PATH = path.join(DATA_DIR, 'puri_complaints.json');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const VALID_BIDANG = new Set<BidangPUPR>(BIDANG_LIST_ORDER);

interface StoredRelayFile {
  activeByPic?: Record<string, Record<string, unknown>>;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder_key';
  return createClient(url, key);
}

function hasRealSupabaseConfig(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return Boolean(url && key && !url.includes('placeholder') && !key.includes('placeholder'));
}

export function getBaileysServerConfig(): { url: string; apiKey: string } {
  let url = (process.env.BAILEYS_API_URL || 'http://localhost:3001').trim();
  if (url.includes('vercel.app')) {
    url = 'https://gps-cc-whatsapp-bot-production.up.railway.app';
  }
  const apiKey = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();
  return { url: url.replace(/\/$/, ''), apiKey };
}

export function normalizeBidangCode(raw?: string | null): BidangPUPR | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase() as BidangPUPR;
  return VALID_BIDANG.has(upper) ? upper : null;
}

export function normalizeDigits(raw?: string | null): string {
  if (!raw) return '';
  let d = String(raw).split('@')[0].replace(/\D/g, '');
  if (d.startsWith('0')) d = `62${d.slice(1)}`;
  return d;
}

export function readStoredComplaintsForBidang(targetBidang: BidangPUPR): ComplaintTicket[] {
  try {
    if (!fs.existsSync(COMPLAINTS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(COMPLAINTS_PATH, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return (parsed as ComplaintTicket[]).filter(
      (c) => normalizeBidangCode(c.bidang) === targetBidang
    );
  } catch {
    return [];
  }
}

export function readOperatorAlertsForBidang(targetBidang: BidangPUPR): BidangOperatorAlertItem[] {
  try {
    if (!fs.existsSync(RELAY_SESSIONS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(RELAY_SESSIONS_PATH, 'utf8')) as StoredRelayFile;
    const mapObj = parsed.activeByPic || {};
    const now = Date.now();
    const list: BidangOperatorAlertItem[] = [];

    for (const [picPhone, raw] of Object.entries(mapObj)) {
      if (!raw || raw.status !== 'ACTIVE') continue;
      const lastActivityAt = String(raw.lastActivityAt || raw.connectedAt || '');
      const lastMs = new Date(lastActivityAt || 0).getTime();
      if (!lastMs || now - lastMs > SESSION_TTL_MS) continue;

      const sessionBidang = normalizeBidangCode(String(raw.bidang || ''));
      if (sessionBidang !== targetBidang) continue;

      const citizenJid = String(raw.citizenJid || '');
      const citizenConvId = String(raw.citizenConvId || (citizenJid ? `conv-${citizenJid}` : ''));
      if (!citizenConvId) continue;

      list.push({
        id: `${picPhone}-${citizenConvId}`,
        bidang: targetBidang,
        namaBidang: String(raw.namaBidang || targetBidang),
        picName: String(raw.picName || 'PIC Bidang'),
        picPhone: normalizeDigits(picPhone),
        citizenName: String(raw.citizenName || 'Warga Garut'),
        citizenPhone: String(raw.citizenPhone || normalizeDigits(citizenJid)),
        citizenConvId,
        citizenJid,
        lastMessageText: String(raw.lastMessageText || ''),
        ticketNumber: typeof raw.ticketNumber === 'string' ? raw.ticketNumber : null,
        alertStatus: raw.alertStatus === 'RESPONDED' ? 'RESPONDED' : 'WAITING',
        connectedAt: String(raw.connectedAt || lastActivityAt),
        lastActivityAt,
        lastRespondedVia:
          raw.lastRespondedVia === 'web' || raw.lastRespondedVia === 'whatsapp'
            ? raw.lastRespondedVia
            : undefined,
        lastRespondedBy: typeof raw.lastRespondedBy === 'string' ? raw.lastRespondedBy : undefined,
      });
    }

    return list.sort(
      (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
    );
  } catch {
    return [];
  }
}

export function markOperatorAlertRespondedByWeb(
  targetBidang: BidangPUPR,
  citizenConvId: string,
  operatorName: string
): boolean {
  try {
    if (!fs.existsSync(RELAY_SESSIONS_PATH)) return false;
    const parsed = JSON.parse(fs.readFileSync(RELAY_SESSIONS_PATH, 'utf8')) as StoredRelayFile;
    const activeByPic = parsed.activeByPic || {};
    const targetDigits = normalizeDigits(citizenConvId.replace(/^conv-/, ''));
    const nowIso = new Date().toISOString();
    let changed = false;

    for (const [picPhone, raw] of Object.entries(activeByPic)) {
      if (!raw || raw.status !== 'ACTIVE') continue;
      if (normalizeBidangCode(String(raw.bidang || '')) !== targetBidang) continue;
      const convId = String(raw.citizenConvId || '');
      const convDigits = normalizeDigits(convId.replace(/^conv-/, '') || String(raw.citizenPhone || ''));
      if (convId !== citizenConvId && (!targetDigits || convDigits !== targetDigits)) continue;

      activeByPic[picPhone] = {
        ...raw,
        alertStatus: 'RESPONDED',
        lastActivityAt: nowIso,
        lastRespondedVia: 'web',
        lastRespondedBy: operatorName,
      };
      changed = true;
    }

    if (changed) {
      fs.writeFileSync(
        RELAY_SESSIONS_PATH,
        JSON.stringify({ ...parsed, activeByPic, updatedAt: nowIso }, null, 2),
        'utf8'
      );
    }
    return changed;
  } catch {
    return false;
  }
}

export async function loadBidangChatThreads(
  targetBidang: BidangPUPR,
  complaints: ComplaintTicket[],
  alerts: BidangOperatorAlertItem[]
): Promise<BidangChatThread[]> {
  const alertByConvId = new Map<string, BidangOperatorAlertItem>();
  const alertByPhone = new Map<string, BidangOperatorAlertItem>();
  for (const al of alerts) {
    alertByConvId.set(al.citizenConvId, al);
    const digits = normalizeDigits(al.citizenPhone || al.citizenConvId.replace(/^conv-/, ''));
    if (digits) alertByPhone.set(digits, al);
  }

  const complaintByConvId = new Map<string, ComplaintTicket>();
  const complaintByPhone = new Map<string, ComplaintTicket>();
  for (const c of complaints) {
    if (c.conversationId) complaintByConvId.set(c.conversationId, c);
    const digits = normalizeDigits(c.nomorKontak);
    if (digits && !complaintByPhone.has(digits)) complaintByPhone.set(digits, c);
  }

  const threadsMap = new Map<string, BidangChatThread>();

  if (hasRealSupabaseConfig()) {
    const supabase = getSupabaseAdmin();
    const { data: convRows, error: convErr } = await supabase
      .from('wa_conversations')
      .select('*, wa_contacts(name, phone_number)')
      .order('updated_at', { ascending: false })
      .limit(200);

    if (!convErr && Array.isArray(convRows)) {
      const matchedConvIds: string[] = [];

      for (const row of convRows as Array<Record<string, unknown>>) {
        const convId = String(row.id || '');
        if (!convId) continue;
        const contactObj = Array.isArray(row.wa_contacts)
          ? (row.wa_contacts[0] as Record<string, unknown> | undefined)
          : (row.wa_contacts as Record<string, unknown> | undefined);

        const rawPhone = String(
          contactObj?.phone_number || convId.replace(/^conv-/, '').split('@')[0]
        );
        const phoneDigits = normalizeDigits(rawPhone);
        const convBidang = normalizeBidangCode(
          typeof row.bidang === 'string' ? row.bidang : null
        );

        const matchedAlert =
          alertByConvId.get(convId) || (phoneDigits ? alertByPhone.get(phoneDigits) : undefined);
        const matchedComplaint =
          complaintByConvId.get(convId) ||
          (phoneDigits ? complaintByPhone.get(phoneDigits) : undefined);

        const belongsToBidang =
          convBidang === targetBidang ||
          Boolean(matchedAlert) ||
          (Boolean(matchedComplaint) &&
            (!convBidang || convBidang === 'SEKRETARIAT' || convBidang === targetBidang));

        if (!belongsToBidang) continue;

        matchedConvIds.push(convId);
        const rawStatus = String(row.status || 'pending');
        const status: BidangChatThread['status'] =
          rawStatus === 'active' ||
          rawStatus === 'bot_handling' ||
          rawStatus === 'resolved' ||
          rawStatus === 'pending'
            ? rawStatus
            : 'pending';

        threadsMap.set(convId, {
          id: convId,
          bidang: targetBidang,
          contactName: String(
            matchedAlert?.citizenName ||
              contactObj?.name ||
              matchedComplaint?.pelapor ||
              rawPhone ||
              'Warga Garut'
          ),
          contactPhone: rawPhone,
          lastMessage: String(row.last_message || matchedAlert?.lastMessageText || ''),
          updatedAt: String(row.updated_at || new Date().toISOString()),
          unreadCount: Number(row.unread_count || 0),
          status,
          layanan: typeof row.layanan === 'string' ? row.layanan : matchedComplaint?.kategori,
          prioritas:
            typeof row.prioritas === 'string' ? row.prioritas : matchedComplaint?.prioritas,
          ticketNumber: matchedAlert?.ticketNumber || matchedComplaint?.nomorTiket || null,
          needsPicCommunication: Boolean(matchedAlert && matchedAlert.alertStatus === 'WAITING'),
          alertStatus: matchedAlert?.alertStatus,
          messages: [],
        });
      }

      if (matchedConvIds.length > 0) {
        const { data: msgRows } = await supabase
          .from('wa_messages')
          .select('*')
          .in('conversation_id', matchedConvIds)
          .order('timestamp', { ascending: true })
          .limit(500);

        if (Array.isArray(msgRows)) {
          for (const m of msgRows as Array<Record<string, unknown>>) {
            const convId = String(m.conversation_id || '');
            const thread = threadsMap.get(convId);
            if (!thread) continue;
            const sType = String(m.sender_type || 'user');
            const senderType: BidangChatMessage['senderType'] =
              sType === 'operator' || sType === 'bot' ? sType : 'user';
            thread.messages.push({
              id: String(m.id || `msg-${thread.messages.length}`),
              conversationId: convId,
              senderType,
              senderName:
                senderType === 'user'
                  ? thread.contactName
                  : senderType === 'bot'
                  ? 'Asisten AI PURI'
                  : `Operator ${targetBidang}`,
              text: String(m.text || ''),
              mediaUrl: typeof m.media_url === 'string' ? m.media_url : null,
              mediaType: typeof m.media_type === 'string' ? m.media_type : null,
              status: String(m.status || 'sent'),
              timestamp: String(m.timestamp || new Date().toISOString()),
            });
          }
        }
      }
    }
  }

  // Fallback / Ensure active PIC alerts always appear in Ruang Chat Bidang even before DB sync
  for (const al of alerts) {
    const existing = Array.from(threadsMap.values()).find(
      (t) =>
        t.id === al.citizenConvId ||
        (al.citizenPhone && normalizeDigits(t.contactPhone) === normalizeDigits(al.citizenPhone))
    );
    if (!existing) {
      threadsMap.set(al.citizenConvId, {
        id: al.citizenConvId,
        bidang: targetBidang,
        contactName: al.citizenName,
        contactPhone: al.citizenPhone,
        lastMessage: al.lastMessageText,
        updatedAt: al.lastActivityAt,
        unreadCount: al.alertStatus === 'WAITING' ? 1 : 0,
        status: 'active',
        layanan: 'Komunikasi PIC Bidang',
        prioritas: 'TINGGI',
        ticketNumber: al.ticketNumber || null,
        needsPicCommunication: al.alertStatus === 'WAITING',
        alertStatus: al.alertStatus,
        messages: al.lastMessageText
          ? [
              {
                id: `alert-msg-${al.id}`,
                conversationId: al.citizenConvId,
                senderType: 'user',
                senderName: al.citizenName,
                text: al.lastMessageText,
                status: 'received',
                timestamp: al.connectedAt,
              },
            ]
          : [],
      });
    }
  }

  return Array.from(threadsMap.values()).sort((a, b) => {
    if (a.needsPicCommunication !== b.needsPicCommunication) {
      return a.needsPicCommunication ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

async function postToBaileysSendMessage(
  baileysUrl: string,
  apiKey: string,
  payload: Record<string, unknown>,
  maxRetries = 2
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string }> {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const res = await fetch(`${baileysUrl}/api/send-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const resData = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) {
        return { ok: true, status: res.status, data: resData };
      }

      const errMsg = String(resData.error || 'WhatsApp gateway gagal mengirim pesan.');
      const isConnectionErr =
        res.status >= 500 ||
        errMsg.toLowerCase().includes('connection closed') ||
        errMsg.toLowerCase().includes('closed') ||
        errMsg.toLowerCase().includes('timeout');

      if (i < maxRetries && isConnectionErr) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      return { ok: false, status: isConnectionErr ? 503 : res.status, data: resData, error: errMsg };
    } catch {
      if (i < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return {
        ok: false,
        status: 503,
        data: {},
        error: 'Server WhatsApp Baileys tidak dapat dihubungi. Pastikan gateway WA aktif.',
      };
    }
  }
  return { ok: false, status: 503, data: {}, error: 'Server WhatsApp Baileys gagal mengirim pesan.' };
}

export async function sendBidangReplyViaBaileys(params: {
  targetBidang: BidangPUPR;
  conversationId: string;
  text: string;
  operatorName: string;
  fallbackPhone?: string;
}): Promise<{ ok: boolean; status: number; message?: BidangChatMessage; error?: string }> {
  const { targetBidang, conversationId, text, operatorName, fallbackPhone } = params;
  let resolved = resolveWhatsAppTarget(conversationId);

  // If @lid lacked reverse mapping and we have a real Indonesian phone fallback, prefer it
  const lidRawLeft = conversationId.replace(/^conv-/, '').split('@')[0].replace(/\D/g, '');
  const fallbackDigits = normalizeDigits(fallbackPhone);
  if (
    resolved.targetJid.endsWith('@lid') &&
    fallbackDigits.length >= 9 &&
    fallbackDigits !== lidRawLeft &&
    fallbackDigits.startsWith('62')
  ) {
    resolved = resolveWhatsAppTarget(fallbackDigits);
  }

  const { url: baileysUrl, apiKey } = getBaileysServerConfig();
  const sendRes = await postToBaileysSendMessage(baileysUrl, apiKey, {
    to: resolved.targetJid,
    text,
    sender: 'operator',
  });

  if (!sendRes.ok) {
    return {
      ok: false,
      status: sendRes.status,
      error: sendRes.error || 'WhatsApp gateway gagal mengirim pesan.',
    };
  }

  const baileysData = sendRes.data;
  const nowIso = new Date().toISOString();
  const savedPayload = (baileysData.saved as Record<string, unknown> | undefined) || {};
  const msgId = String(savedPayload.id || `msg-bidang-${Date.now()}`);
  const msgTimestamp = String(savedPayload.timestamp || nowIso);

  if (hasRealSupabaseConfig()) {
    try {
      const supabase = getSupabaseAdmin();
      await supabase
        .from('wa_conversations')
        .update({
          last_message: text,
          status: 'active',
          unread_count: 0,
          bidang: targetBidang,
          assigned_operator: operatorName,
          updated_at: msgTimestamp,
        })
        .eq('id', conversationId);

      await supabase.from('wa_messages').upsert(
        {
          id: msgId,
          conversation_id: conversationId,
          sender_type: 'operator',
          text,
          status: 'sent',
          timestamp: msgTimestamp,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    } catch (dbErr) {
      console.warn('[BidangChatServer] WA terkirim namun gagal sinkron Supabase:', dbErr);
    }
  }

  markOperatorAlertRespondedByWeb(targetBidang, conversationId, operatorName);

  return {
    ok: true,
    status: 200,
    message: {
      id: msgId,
      conversationId,
      senderType: 'operator',
      senderName: operatorName,
      text,
      status: 'sent',
      timestamp: msgTimestamp,
    },
  };
}
