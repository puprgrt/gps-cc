import { NextRequest, NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/routeAuth';
import { SipekaService } from '@/sipeka/services/sipekaService';
import { SipekaWorkflowEngine } from '@/sipeka/workflow/stateMachine';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const access = await requireApiRole(['super_admin', 'admin', 'operator']);
  if (access.response) return access.response;

  // PDF generation and official BSrE verification are not integrated yet.
  // Never return a placeholder drive URL or a fabricated legal signature status.
  return NextResponse.json(
    {
      success: false,
      error: 'Penerbitan PDF dan verifikasi TTE resmi BSrE belum terintegrasi. Dokumen legal belum dapat diterbitkan melalui sistem ini.',
    },
    { status: 503 }
  );
}
