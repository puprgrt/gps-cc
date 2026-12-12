const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SIMASET_STORE_PATH = path.resolve(__dirname, '../data/cc_simaset_store.json');

function isSimasetAssetReportMessage(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;
  const upper = raw.toUpperCase();
  if (/(^|\s)#(ASET|SIMASET)\b/i.test(raw)) return true;
  if (/PUPR-GRT-(SDA|BM|AMPL|GN)-/i.test(upper)) return true;
  if (/^(ASET|SIMASET|LAPOR\s+ASET)\s*[:\-]/i.test(raw)) return true;
  return false;
}

function extractCoordinates(text, enrichedMetadata) {
  const latMeta = enrichedMetadata && Number(enrichedMetadata.degreesLatitude);
  const lngMeta = enrichedMetadata && Number(enrichedMetadata.degreesLongitude);
  if (Number.isFinite(latMeta) && Number.isFinite(lngMeta)) {
    return { latitude: latMeta, longitude: lngMeta };
  }

  const raw = String(text || '');
  const mapMatch = raw.match(/(-?\d{1,2}\.\d{3,8})\s*,\s*(1\d{2}\.\d{3,8})/);
  if (mapMatch) {
    const lat = Number(mapMatch[1]);
    const lng = Number(mapMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }
  return { latitude: null, longitude: null };
}

function saveFallbackWaReportToLocalStore(payload) {
  try {
    let store = {
      assets: [],
      references: [],
      components: [],
      geometry_history: [],
      inspections: [],
      documents: [],
      maintenance: [],
      responsibilities: [],
      wa_reports: [],
    };
    if (fs.existsSync(SIMASET_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SIMASET_STORE_PATH, 'utf8'));
      store = { ...store, ...parsed };
    }
    const existing = store.wa_reports.find((r) => r.wa_message_id === payload.wa_message_id);
    if (existing) {
      return { duplicate: true, replyText: existing.reply_message || '' };
    }
    const now = new Date().toISOString();
    const record = {
      id: crypto.randomUUID(),
      wa_message_id: payload.wa_message_id,
      conversation_id: payload.conversation_id || null,
      sender_jid: payload.sender_jid || null,
      sender_phone: payload.sender_phone,
      sender_name: payload.sender_name,
      is_authorized_sender: false,
      raw_text: payload.raw_text,
      media_type: payload.media_type || null,
      latitude: payload.latitude,
      longitude: payload.longitude,
      reported_at: now,
      ai_extraction: {
        damage_description: payload.raw_text,
        latitude: payload.latitude,
        longitude: payload.longitude,
      },
      matching_certainty: 'UNMATCHED',
      matching_candidates: [],
      verification_status: 'PENDING_VERIFICATION',
      created_at: now,
    };
    store.wa_reports.unshift(record);
    fs.mkdirSync(path.dirname(SIMASET_STORE_PATH), { recursive: true });
    fs.writeFileSync(SIMASET_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    return {
      duplicate: false,
      replyText:
        `📋 *SIMASET PUPR GARUT — ANTREAN VERIFIKASI*\n` +
        `Terima kasih *${payload.sender_name}*, laporan kondisi aset Anda telah tercatat di antrean verifikasi SIMASET PUPR Garut.`,
    };
  } catch (err) {
    console.warn('[simasetWaBridge] Fallback local store failed:', err.message);
    return null;
  }
}

async function tryIngestAssetReportFromBaileys({
  client,
  senderJid,
  cleanPhone,
  pushName,
  messageId,
  text,
  type,
  enrichedMetadata,
  mediaBase64,
}) {
  if (!isSimasetAssetReportMessage(text)) {
    return false;
  }

  const msgId = String(messageId || `wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  const { latitude, longitude } = extractCoordinates(text, enrichedMetadata);
  const baseUrl = String(
    process.env.NEXT_PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000'
  )
    .trim()
    .replace(/\/$/, '');
  const apiKey = String(process.env.BAILEYS_API_KEY || 'pupr-garut-baileys-key-2026')
    .replace(/^["']|["']$/g, '')
    .trim();

  const payload = {
    wa_message_id: msgId,
    conversation_id: `conv-${senderJid}`,
    sender_jid: senderJid,
    sender_phone: cleanPhone || senderJid.split('@')[0],
    sender_name: pushName || 'Pelapor WA',
    raw_text: String(text || '').trim(),
    latitude,
    longitude,
    media_type:
      enrichedMetadata?.mimetype ||
      (type === 'image' ? 'image/jpeg' : type === 'document' ? 'application/pdf' : null),
    media_base64: mediaBase64 || null,
    media_filename: enrichedMetadata?.fileName || null,
  };

  let replyText = '';
  let duplicate = false;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${baseUrl}/api/command-center/assets/wa-reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-baileys-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      if (json && json.success && json.data) {
        duplicate = Boolean(json.data.duplicate);
        replyText = String(json.data.replyText || '');
      }
    }
  } catch (err) {
    console.warn('[simasetWaBridge] Forward ke Next.js API gagal, menggunakan penyimpanan lokal:', err.message);
  }

  if (!replyText && !duplicate) {
    const fallback = saveFallbackWaReportToLocalStore(payload);
    if (fallback) {
      duplicate = fallback.duplicate;
      replyText = fallback.replyText;
    }
  }

  if (!duplicate && replyText && client && typeof client.sendMessageReliable === 'function') {
    try {
      await client.sendMessageReliable(senderJid, { text: replyText });
      if (typeof client.addLog === 'function') {
        client.addLog('SIMASET_WA_REPORT', `Laporan aset SIMASET dari ${pushName} (${cleanPhone}) dicatat.`);
      }
    } catch (sendErr) {
      console.warn('[simasetWaBridge] Gagal mengirim konfirmasi WA:', sendErr.message);
    }
  }

  return true;
}

module.exports = {
  isSimasetAssetReportMessage,
  tryIngestAssetReportFromBaileys,
};
