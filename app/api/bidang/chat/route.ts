import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';
import {
  normalizeBidangCode,
  readStoredComplaintsForBidang,
  readOperatorAlertsForBidang,
  loadBidangChatThreads,
  sendBidangReplyViaBaileys,
} from '@/lib/bidangChatServer';
import type { BidangPUPR } from '@/domain/models';

interface SessionUserShape {
  name?: string | null;
  email?: string | null;
  role?: string;
  bidang?: string;
}

async function resolveScopedBidang(requestedRaw: string | null) {
  const session = await auth();
  if (!session?.user) {
    return { ok: false as const, status: 401, error: 'Autentikasi diperlukan.' };
  }

  const user = session.user as SessionUserShape;
  const role = user.role || 'viewer';
  const userBidang = normalizeBidangCode(user.bidang) || 'SEKRETARIAT';

  if (role === 'viewer' || role === 'upt') {
    return {
      ok: false as const,
      status: 403,
      error: 'Akses ditolak. Akun Anda tidak memiliki akses Ruang Chat Bidang.',
    };
  }

  const canSwitchBidang = role === 'super_admin' || role === 'admin' || role === 'operator';
  const requestedBidang = normalizeBidangCode(requestedRaw);

  if (role === 'bidang' && requestedBidang && requestedBidang !== userBidang) {
    return {
      ok: false as const,
      status: 403,
      error: `Akses dibatasi: akun Anda hanya berwenang untuk ${BIDANG_META_MAP[userBidang].namaBidang}.`,
    };
  }

  const targetBidang: BidangPUPR = canSwitchBidang ? requestedBidang || userBidang : userBidang;
  return { ok: true as const, user, role, targetBidang };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const scoped = await resolveScopedBidang(searchParams.get('bidang'));
    if (!scoped.ok) {
      return NextResponse.json({ success: false, error: scoped.error }, { status: scoped.status });
    }

    const { targetBidang } = scoped;
    const complaints = readStoredComplaintsForBidang(targetBidang);
    const alerts = readOperatorAlertsForBidang(targetBidang);
    const threads = await loadBidangChatThreads(targetBidang, complaints, alerts);

    return NextResponse.json({
      success: true,
      data: {
        bidang: targetBidang,
        namaBidang: BIDANG_META_MAP[targetBidang].namaBidang,
        alerts,
        threads,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat Ruang Chat Bidang.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      bidang?: string;
      conversationId?: string;
      text?: string;
    };

    const scoped = await resolveScopedBidang(body.bidang || null);
    if (!scoped.ok) {
      return NextResponse.json({ success: false, error: scoped.error }, { status: scoped.status });
    }

    const conversationId = typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!conversationId || !text) {
      return NextResponse.json(
        { success: false, error: 'conversationId dan isi pesan wajib diisi.' },
        { status: 400 }
      );
    }

    if (text.length > 4000) {
      return NextResponse.json(
        { success: false, error: 'Panjang balasan maksimal 4000 karakter.' },
        { status: 400 }
      );
    }

    const { targetBidang, role, user } = scoped;
    const complaints = readStoredComplaintsForBidang(targetBidang);
    const alerts = readOperatorAlertsForBidang(targetBidang);
    const threads = await loadBidangChatThreads(targetBidang, complaints, alerts);

    const ownedThread = threads.find((t) => t.id === conversationId);
    if (!ownedThread && role === 'bidang') {
      return NextResponse.json(
        {
          success: false,
          error: `Percakapan ini tidak terdaftar pada ${BIDANG_META_MAP[targetBidang].namaBidang}.`,
        },
        { status: 403 }
      );
    }

    const operatorName =
      user.name || `${BIDANG_META_MAP[targetBidang].namaBidang} (${user.email || 'PIC'})`;

    const sendRes = await sendBidangReplyViaBaileys({
      targetBidang,
      conversationId,
      text,
      operatorName,
      fallbackPhone: ownedThread?.contactPhone,
    });

    if (!sendRes.ok) {
      return NextResponse.json(
        { success: false, error: sendRes.error || 'Gagal mengirim pesan WhatsApp.' },
        { status: sendRes.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Balasan WhatsApp berhasil dikirim ke pengadu.',
      data: sendRes.message,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengirim balasan WhatsApp.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
