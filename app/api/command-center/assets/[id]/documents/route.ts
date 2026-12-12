import { NextRequest, NextResponse } from 'next/server';
import { canManageCommandCenter, getCommandCenterActor } from '@/lib/commandCenterServer';
import { getSimasetAssetDetail, saveSimasetDocument } from '@/lib/simasetServer';

export const dynamic = 'force-dynamic';

function canEditSimaset(role: string): boolean {
  return canManageCommandCenter(role) || role === 'bidang' || role === 'upt';
}

const ALLOWED_MIME_PREFIXES = ['image/', 'application/pdf'];

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const detail = await getSimasetAssetDetail(decodeURIComponent(id));
  if (!detail) {
    return NextResponse.json({ success: false, error: 'Aset tidak ditemukan.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: detail.documents });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCommandCenterActor();
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!canEditSimaset(actor.role)) {
    return NextResponse.json(
      { success: false, error: 'Role tidak memiliki izin mengunggah berkas aset.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const assetId = decodeURIComponent(id);

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const category = String(formData.get('doc_category') || 'FOTO_LAPANGAN').trim();
    const caption = String(formData.get('caption') || '').trim();

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'File foto atau dokumen wajib dipilih.' },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: 'Ukuran berkas maksimal 10 MB.' },
        { status: 400 }
      );
    }

    const mime = (file.type || 'application/octet-stream').toLowerCase();
    const isAllowed = ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p));
    if (!isAllowed) {
      return NextResponse.json(
        { success: false, error: 'Hanya foto (JPG/PNG/WebP) atau dokumen PDF yang diizinkan.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveSimasetDocument(
      {
        asset_id: assetId,
        doc_category: category,
        file_name: file.name,
        mime_type: mime,
        buffer,
        caption: caption || undefined,
      },
      actor
    );

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Gagal mengunggah dokumen aset.',
      },
      { status: 500 }
    );
  }
}
