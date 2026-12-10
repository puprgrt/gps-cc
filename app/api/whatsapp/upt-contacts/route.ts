import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getBaileysConfig, loadUptSettings, saveUptSettings } from '@/lib/uptWorkspaceServer';

interface SessionUserShape {
  name?: string | null;
  email?: string | null;
  role?: string;
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Autentikasi diperlukan.' }, { status: 401 });
    }

    const user = session.user as SessionUserShape;
    const role = user.role || 'viewer';
    if (
      role !== 'super_admin' &&
      role !== 'admin' &&
      role !== 'operator' &&
      role !== 'kepala_dinas' &&
      role !== 'sekretaris_dinas'
    ) {
      return NextResponse.json(
        { success: false, error: 'Akses ditolak. Hanya Admin/Operator/Pimpinan.' },
        { status: 403 }
      );
    }

    const data = await loadUptSettings();
    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat pengaturan WA UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Autentikasi diperlukan.' }, { status: 401 });
    }

    const user = session.user as SessionUserShape;
    const role = user.role || 'viewer';
    if (role !== 'super_admin' && role !== 'admin' && role !== 'operator') {
      return NextResponse.json(
        { success: false, error: 'Akses ditolak. Hanya Admin/Operator yang dapat mengubah pengaturan UPT.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      settings?: unknown;
      updatedBy?: string;
      targetUptId?: string;
      targetUptNomorWa?: string;
      bidang?: string;
      kecamatan?: string;
    };

    if (body.action === 'TEST_FORWARD') {
      const { url: baileysUrl, apiKey } = getBaileysConfig();
      const testRes = await fetch(`${baileysUrl}/api/forward-upt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-baileys-api-key': apiKey,
        },
        body: JSON.stringify({
          type: 'PENGADUAN',
          bidang: body.bidang || 'BINA_MARGA',
          ticketNumber: `TEST-UPT-${Date.now().toString().slice(-4)}`,
          targetUptId: body.targetUptId,
          targetUptNomorWa: body.targetUptNomorWa,
          kecamatan: body.kecamatan,
          lokasi: `Jl. Raya Kecamatan ${body.kecamatan || 'Garut'}`,
          pelaporName: 'Uji Coba Admin GPS-CC',
          pelaporPhone: '628000000000',
          judul: 'Uji Coba Pengiriman Disposisi WA PIC UPT Kecamatan',
          deskripsi:
            'Pesan uji coba konektivitas WhatsApp dari Pengaturan Admin UPT Kecamatan Dinas PUPR Garut.',
          prioritas: 'NORMAL',
          isUptTest: true,
          dispatchedBy: user.name || user.email || 'Admin Command Center',
        }),
      });
      const testBody = (await testRes.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      return NextResponse.json(testBody, { status: testBody.success ? 200 : 400 });
    }

    const saved = await saveUptSettings(
      body.settings,
      body.updatedBy || user.name || user.email || 'Admin Command Center'
    );

    return NextResponse.json({
      success: true,
      message: 'Pengaturan nomor WhatsApp 42 UPT Kecamatan berhasil disimpan.',
      data: saved,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan WA UPT.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
