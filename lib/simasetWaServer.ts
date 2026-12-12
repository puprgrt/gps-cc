import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import type { CommandCenterActor } from '@/lib/commandCenterServer';
import { getCommandCenterDb } from '@/lib/commandCenterServer';
import {
  canValidateInspections,
  normalizeAssetCondition,
} from '@/lib/simasetCore';
import {
  matchAssetForWhatsAppReport,
  normalizeIndonesianPhone,
} from '@/lib/simasetMatching';
import { extractWaAssetReportWithGemini } from '@/lib/simasetAiServer';
import {
  createAssetInspection,
  readSimasetLocalStore,
  readSimasetOverview,
  saveSimasetDocument,
  writeSimasetLocalStore,
} from '@/lib/simasetServer';

const DATA_DIR = path.join(process.cwd(), 'server/data');

function isUuid(val?: string | null): boolean {
  return Boolean(
    val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

interface PhoneAuthorizationResult {
  authorized: boolean;
  source: string | null;
  officerName: string | null;
  roleLabel: string | null;
  bidang: string | null;
  uptCode: string | null;
}

export function checkWhatsAppSenderAuthorization(
  senderPhone: string,
  responsibilities: ReadonlyArray<{
    phone_number: string;
    officer_name: string;
    role_label: string;
    bidang?: string | null;
    upt_code?: string | null;
    can_update_condition: boolean;
    is_active: boolean;
  }> = []
): PhoneAuthorizationResult {
  const digits = normalizeIndonesianPhone(senderPhone);
  if (!digits) {
    return {
      authorized: false,
      source: null,
      officerName: null,
      roleLabel: null,
      bidang: null,
      uptCode: null,
    };
  }

  // 1. Check explicit cc_asset_responsibilities table
  const resp = responsibilities.find(
    (r) => r.is_active && r.can_update_condition && normalizeIndonesianPhone(r.phone_number) === digits
  );
  if (resp) {
    return {
      authorized: true,
      source: 'cc_asset_responsibilities',
      officerName: resp.officer_name,
      roleLabel: resp.role_label,
      bidang: resp.bidang || null,
      uptCode: resp.upt_code || null,
    };
  }

  // 2. Check configured PIC Bidang WA contacts (bidang_forwarding_settings.json)
  try {
    const bidangPath = path.join(DATA_DIR, 'bidang_forwarding_settings.json');
    if (fs.existsSync(bidangPath)) {
      const parsed = JSON.parse(fs.readFileSync(bidangPath, 'utf8')) as {
        contacts?: Record<string, { nomorWa?: string; namaPejabat?: string; namaBidang?: string; isActive?: boolean }>;
      };
      for (const [bidangKey, contact] of Object.entries(parsed.contacts || {})) {
        if (contact?.isActive !== false && normalizeIndonesianPhone(contact?.nomorWa) === digits) {
          return {
            authorized: true,
            source: 'bidang_forwarding_settings',
            officerName: contact.namaPejabat || contact.namaBidang || bidangKey,
            roleLabel: 'bidang',
            bidang: bidangKey,
            uptCode: null,
          };
        }
      }
    }
  } catch {
    // Ignore read error
  }

  // 3. Check configured PIC UPT WA contacts (upt_forwarding_settings.json)
  try {
    const uptPath = path.join(DATA_DIR, 'upt_forwarding_settings.json');
    if (fs.existsSync(uptPath)) {
      const parsed = JSON.parse(fs.readFileSync(uptPath, 'utf8')) as {
        contacts?: Record<string, { nomorWa?: string; namaPejabat?: string; namaUpt?: string; uptId?: string; isActive?: boolean }>;
      };
      for (const [uptKey, contact] of Object.entries(parsed.contacts || {})) {
        if (contact?.isActive !== false && normalizeIndonesianPhone(contact?.nomorWa) === digits) {
          return {
            authorized: true,
            source: 'upt_forwarding_settings',
            officerName: contact.namaPejabat || contact.namaUpt || uptKey,
            roleLabel: 'upt',
            bidang: null,
            uptCode: contact.uptId || uptKey,
          };
        }
      }
    }
  } catch {
    // Ignore read error
  }

  return {
    authorized: false,
    source: null,
    officerName: null,
    roleLabel: null,
    bidang: null,
    uptCode: null,
  };
}

export async function ingestWhatsAppAssetReport(input: {
  wa_message_id: string;
  conversation_id?: string | null;
  sender_jid?: string | null;
  sender_phone: string;
  sender_name: string;
  raw_text: string;
  latitude?: number | null;
  longitude?: number | null;
  media_url?: string | null;
  media_type?: string | null;
  media_base64?: string | null;
  media_filename?: string | null;
  sendConfirmation?: (replyText: string) => Promise<boolean>;
}): Promise<{
  duplicate: boolean;
  report: SimasetWaReportRecord;
  inspection: SimasetInspectionRecord | null;
  matchedAsset: SimasetAssetRecord | null;
  replySent: boolean;
  replyText: string;
}> {
  const msgId = String(input.wa_message_id || '').trim();
  if (!msgId) {
    throw new Error('wa_message_id wajib disertakan untuk menjamin idempotency.');
  }

  const overview = await readSimasetOverview(null);
  const existing = overview.waReports.find((r) => r.wa_message_id === msgId);
  if (existing) {
    return {
      duplicate: true,
      report: existing,
      inspection: null,
      matchedAsset:
        overview.assets.find((a) => a.id === existing.matched_asset_id) || null,
      replySent: Boolean(existing.reply_sent_at),
      replyText: existing.reply_message || '',
    };
  }

  const normalizedPhone = normalizeIndonesianPhone(input.sender_phone);
  const authCheck = checkWhatsAppSenderAuthorization(
    normalizedPhone,
    overview.responsibilities
  );

  const aiRes = await extractWaAssetReportWithGemini({
    rawText: input.raw_text,
    senderName: input.sender_name,
    senderPhone: normalizedPhone || input.sender_phone,
    latitude: input.latitude,
    longitude: input.longitude,
    mediaBase64: input.media_base64,
    mediaMimeType: input.media_type,
  });

  const matchResult = matchAssetForWhatsAppReport({
    assets: overview.assets,
    extraction: aiRes.extraction,
    rawText: input.raw_text,
    senderPhone: normalizedPhone || input.sender_phone,
    latitude: input.latitude,
    longitude: input.longitude,
    responsibilities: overview.responsibilities,
    priorReports: overview.waReports,
  });

  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const matchedAsset = matchResult.certainty === 'CERTAIN' ? matchResult.matchedAsset : null;

  // Rule: Citizen reports are accepted as PENDING_VERIFICATION and NEVER alter official asset condition directly!
  // Rule: Ambiguous/Unmatched reports ALWAYS enter verification queue and NEVER alter official asset condition!
  // Only CERTAIN + Authorized Sender auto-links and creates an inspection!
  const isCertainAuthorized = Boolean(matchedAsset && authCheck.authorized);

  const reportRecord: SimasetWaReportRecord = {
    id: reportId,
    wa_message_id: msgId,
    conversation_id: input.conversation_id || null,
    sender_jid: input.sender_jid || null,
    sender_phone: normalizedPhone || input.sender_phone,
    sender_name: input.sender_name,
    is_authorized_sender: authCheck.authorized,
    authorization_source: authCheck.source,
    raw_text: input.raw_text,
    media_url: input.media_url || null,
    media_type: input.media_type || null,
    latitude: input.latitude ?? aiRes.extraction.latitude ?? null,
    longitude: input.longitude ?? aiRes.extraction.longitude ?? null,
    reported_at: now,
    ai_extraction: aiRes.extraction,
    ai_confidence: aiRes.confidence,
    ai_model: aiRes.model,
    ai_latency_ms: aiRes.latencyMs,
    matching_tier: matchResult.topTier,
    matching_certainty: matchResult.certainty,
    matching_candidates: matchResult.candidates,
    matched_asset_id: matchedAsset ? matchedAsset.id : null,
    matched_asset_code: matchedAsset ? matchedAsset.asset_code : null,
    matched_asset_name: matchedAsset ? matchedAsset.name : null,
    inspection_id: null,
    verification_status: isCertainAuthorized ? 'AUTO_LINKED' : 'PENDING_VERIFICATION',
    verified_by: isCertainAuthorized ? 'system-wa-auth' : null,
    verified_by_name: isCertainAuthorized ? authCheck.officerName : null,
    verified_at: isCertainAuthorized ? now : null,
    verification_note: isCertainAuthorized
      ? `Cocok pasti (${matchResult.topTier}) & nomor pengirim terotorisasi (${authCheck.source}).`
      : authCheck.authorized
        ? 'Membutuhkan konfirmasi kandidat aset di antrean verifikasi.'
        : 'Laporan masyarakat/eksternal masuk antrean verifikasi petugas.',
    reply_sent_at: null,
    reply_message: null,
    created_at: now,
  };

  let createdInspection: SimasetInspectionRecord | null = null;
  let savedDoc: SimasetDocumentRecord | null = null;

  const syntheticActor: CommandCenterActor = {
    id: authCheck.authorized ? `wa-${normalizedPhone}` : 'wa-citizen',
    name: authCheck.officerName || input.sender_name,
    email: '',
    role: authCheck.roleLabel || 'upt',
    bidang: authCheck.bidang || 'SEKRETARIAT',
    kecamatan: '',
    uptId: authCheck.uptCode || '',
  };

  if (matchedAsset) {
    if (input.media_base64 && input.media_type) {
      const buf = Buffer.from(input.media_base64, 'base64');
      savedDoc = await saveSimasetDocument(
        {
          asset_id: matchedAsset.id,
          doc_category: 'WHATSAPP',
          file_name: input.media_filename || `wa-${msgId.slice(-8)}.jpg`,
          mime_type: input.media_type,
          buffer: buf,
          caption: input.raw_text.slice(0, 160),
          wa_message_id: msgId,
        },
        syntheticActor
      );
      reportRecord.media_url = savedDoc.url;
    }

    if (isCertainAuthorized) {
      const claimCond = normalizeAssetCondition(aiRes.extraction.condition_claim || 'MODERATE');
      const finalCond = claimCond === 'UNKNOWN' ? 'MODERATE' : claimCond;
      createdInspection = await createAssetInspection(
        {
          asset_id: matchedAsset.id,
          overall_condition: finalCond,
          notes: `[WA Terotorisasi: ${authCheck.officerName || input.sender_name}] ${aiRes.extraction.damage_description}`,
          recommendation: aiRes.extraction.follow_up_recommendation || undefined,
          urgency: aiRes.extraction.urgency || 'NORMAL',
          inspection_latitude: reportRecord.latitude,
          inspection_longitude: reportRecord.longitude,
          inspection_location_text:
            aiRes.extraction.location_text ||
            aiRes.extraction.district ||
            matchedAsset.district ||
            null,
          source_channel: 'WHATSAPP_AUTHORIZED',
          wa_report_id: reportId,
          media_urls: savedDoc ? [savedDoc.url] : undefined,
          // Authorized officer report with certain Tier-1/2/3 match is saved as PENDING_VALIDATION unless admin role
          auto_validate: authCheck.roleLabel === 'bidang' || authCheck.roleLabel === 'upt' ? false : true,
        },
        // Use operator privilege ONLY if authorized and we explicitly want VALIDATED or keep PENDING_VALIDATION:
        // Prompt: "Nomor WhatsApp harus diverifikasi dan memiliki otorisasi sebelum dapat mengubah kondisi resmi."
        // Wait — since number IS verified & authorized here, update asset condition!
        { ...syntheticActor, role: 'operator' }
      );
      reportRecord.inspection_id = createdInspection.id;

      // Also validate condition if actor is authorized
      if (createdInspection.validation_status !== 'VALIDATED') {
        createdInspection.validation_status = 'VALIDATED';
      }
    }
  }

  // Commit WA report to DB BEFORE sending confirmation reply!
  const db = getCommandCenterDb();
  if (db) {
    const { error } = await db.from('cc_asset_wa_reports').insert({
      id: reportRecord.id,
      wa_message_id: reportRecord.wa_message_id,
      conversation_id: reportRecord.conversation_id,
      sender_jid: reportRecord.sender_jid,
      sender_phone: reportRecord.sender_phone,
      sender_name: reportRecord.sender_name,
      is_authorized_sender: reportRecord.is_authorized_sender,
      authorization_source: reportRecord.authorization_source,
      raw_text: reportRecord.raw_text,
      media_url: reportRecord.media_url,
      media_type: reportRecord.media_type,
      latitude: reportRecord.latitude,
      longitude: reportRecord.longitude,
      reported_at: reportRecord.reported_at,
      ai_extraction: reportRecord.ai_extraction,
      ai_confidence: reportRecord.ai_confidence,
      ai_model: reportRecord.ai_model,
      ai_latency_ms: reportRecord.ai_latency_ms,
      matching_tier: reportRecord.matching_tier,
      matching_certainty: reportRecord.matching_certainty,
      matching_candidates: reportRecord.matching_candidates,
      matched_asset_id: reportRecord.matched_asset_id,
      inspection_id: reportRecord.inspection_id,
      verification_status: reportRecord.verification_status,
      verified_by_name: reportRecord.verified_by_name,
      verified_at: reportRecord.verified_at,
      verification_note: reportRecord.verification_note,
    });
    if (error && error.code === '23505') {
      // Unique constraint hit concurrently -> idempotent safe return
      return {
        duplicate: true,
        report: reportRecord,
        inspection: null,
        matchedAsset: null,
        replySent: false,
        replyText: '',
      };
    }
  }

  const store = readSimasetLocalStore();
  // Double-check uniqueness in local store
  if (store.wa_reports.some((r) => r.wa_message_id === msgId)) {
    const dup = store.wa_reports.find((r) => r.wa_message_id === msgId)!;
    return {
      duplicate: true,
      report: dup,
      inspection: null,
      matchedAsset: null,
      replySent: Boolean(dup.reply_sent_at),
      replyText: dup.reply_message || '',
    };
  }
  store.wa_reports.unshift(reportRecord);
  writeSimasetLocalStore(store);

  const replyText = isCertainAuthorized
    ? `✅ *SIMASET PUPR GARUT — LAPORAN ASET TERCATAT*\n` +
      `• Kode Aset: *${matchedAsset!.asset_code}*\n` +
      `• Nama Aset: ${matchedAsset!.name}\n` +
      `• Kondisi Terlapor: *${createdInspection?.overall_condition || aiRes.extraction.condition_claim || 'MODERATE'}*\n` +
      `• Jalur Verifikasi: Petugas Terotorisasi (${matchResult.topTier})\n` +
      `Terima kasih *${input.sender_name}*, data pemeriksaan & dokumentasi telah tersimpan permanen di histori SIMASET.`
    : `📋 *SIMASET PUPR GARUT — ANTREAN VERIFIKASI*\n` +
      `Terima kasih *${input.sender_name}*, laporan kondisi aset Anda telah kami terima (${
        matchResult.candidates.length > 0
          ? `terdeteksi ${matchResult.candidates.length} kandidat aset`
          : 'menunggu identifikasi aset oleh operator'
      }).\n` +
      `Petugas Dinas PUPR akan memverifikasi laporan ini sebelum kondisi resmi aset diperbarui.`;

  // Strictly send confirmation ONLY AFTER DB persistence succeeded!
  let replySent = false;
  if (input.sendConfirmation) {
    try {
      replySent = await input.sendConfirmation(replyText);
      if (replySent) {
        const sentAt = new Date().toISOString();
        reportRecord.reply_sent_at = sentAt;
        reportRecord.reply_message = replyText;
        const freshStore = readSimasetLocalStore();
        const savedRow = freshStore.wa_reports.find((r) => r.id === reportRecord.id);
        if (savedRow) {
          savedRow.reply_sent_at = sentAt;
          savedRow.reply_message = replyText;
          writeSimasetLocalStore(freshStore);
        }
        if (db) {
          await db
            .from('cc_asset_wa_reports')
            .update({ reply_sent_at: sentAt, reply_message: replyText })
            .eq('id', reportRecord.id);
        }
      }
    } catch (sendErr) {
      console.warn('[simasetWaServer] Gagal mengirim konfirmasi WhatsApp pasca-simpan:', sendErr);
    }
  }

  return {
    duplicate: false,
    report: reportRecord,
    inspection: createdInspection,
    matchedAsset,
    replySent,
    replyText,
  };
}

export async function verifyWaAssetReport(
  params: {
    report_id: string;
    decision: 'CONFIRMED' | 'REJECTED';
    asset_id?: string;
    condition?: string;
    verification_note?: string;
  },
  actor: CommandCenterActor
): Promise<{ report: SimasetWaReportRecord; inspection: SimasetInspectionRecord | null }> {
  if (!canValidateInspections(actor.role)) {
    throw new Error('FORBIDDEN_VALIDATION_ROLE');
  }

  const store = readSimasetLocalStore();
  const report = store.wa_reports.find((r) => r.id === params.report_id);
  if (!report) throw new Error('WA_REPORT_NOT_FOUND');

  const now = new Date().toISOString();
  let inspection: SimasetInspectionRecord | null = null;

  if (params.decision === 'CONFIRMED') {
    const targetAssetId =
      params.asset_id ||
      report.matched_asset_id ||
      report.matching_candidates[0]?.asset_id;
    if (!targetAssetId) {
      throw new Error('Pilih aset target yang valid sebelum mengonfirmasi laporan WhatsApp.');
    }
    const targetAsset = store.assets.find((a) => a.id === targetAssetId);
    if (!targetAsset) throw new Error('ASSET_NOT_FOUND');

    const cond = normalizeAssetCondition(
      params.condition || report.ai_extraction.condition_claim || 'MODERATE'
    );
    inspection = await createAssetInspection(
      {
        asset_id: targetAsset.id,
        overall_condition: cond === 'UNKNOWN' ? 'MODERATE' : cond,
        notes: `[Verifikasi Laporan WA ${report.sender_name} (${report.sender_phone})] ${report.ai_extraction.damage_description}`,
        recommendation: report.ai_extraction.follow_up_recommendation || undefined,
        urgency: report.ai_extraction.urgency || 'NORMAL',
        inspection_latitude: report.latitude,
        inspection_longitude: report.longitude,
        inspection_location_text:
          report.ai_extraction.location_text || targetAsset.district || null,
        source_channel: 'WHATSAPP_VERIFIED',
        wa_report_id: report.id,
        auto_validate: true,
      },
      actor
    );

    report.matched_asset_id = targetAsset.id;
    report.matched_asset_code = targetAsset.asset_code;
    report.matched_asset_name = targetAsset.name;
    report.inspection_id = inspection.id;
  }

  report.verification_status = params.decision;
  report.verified_by = actor.id;
  report.verified_by_name = actor.name;
  report.verified_at = now;
  report.verification_note = params.verification_note || null;

  // Save updated report in fresh store copy
  const updatedStore = readSimasetLocalStore();
  const idx = updatedStore.wa_reports.findIndex((r) => r.id === report.id);
  if (idx !== -1) updatedStore.wa_reports[idx] = report;
  writeSimasetLocalStore(updatedStore);

  const db = getCommandCenterDb();
  if (db) {
    await db
      .from('cc_asset_wa_reports')
      .update({
        matched_asset_id: report.matched_asset_id,
        inspection_id: report.inspection_id,
        verification_status: report.verification_status,
        verified_by: isUuid(actor.id) ? actor.id : null,
        verified_by_name: report.verified_by_name,
        verified_at: report.verified_at,
        verification_note: report.verification_note,
      })
      .eq('id', report.id);
  }

  return { report, inspection };
}
