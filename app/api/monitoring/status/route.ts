import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getBaileysConfig } from '@/lib/uptWorkspaceServer';

interface BaileysSocketStatus {
  status?: string;
  qrCodeRaw?: string | null;
  pairingCode?: string | null;
  userInfo?: {
    id?: string;
    name?: string;
    phone?: string;
  } | null;
  baileysVersion?: string;
  serverTime?: string;
  logs?: Array<{
    id?: string;
    timestamp?: string;
    event?: string;
    details?: string;
    level?: string;
  }>;
  inboundMessagesCount?: number;
  contactsSyncedCount?: number;
  reconnection?: {
    reconnectAttempts?: number;
    maxReconnectAttempts?: number;
    isReconnecting?: boolean;
  };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { url: baileysUrl, apiKey } = getBaileysConfig();
    const start = Date.now();
    let baileysOnline = false;
    let baileysLatencyMs = 0;
    let baileysError: string | null = null;
    let socketStatus: BaileysSocketStatus | null = null;

    try {
      const healthRes = await fetch(`${baileysUrl}/health`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      });
      baileysLatencyMs = Date.now() - start;
      baileysOnline = healthRes.ok;

      if (baileysOnline) {
        const statusRes = await fetch(`${baileysUrl}/api/status`, {
          headers: { 'x-baileys-api-key': apiKey },
          cache: 'no-store',
          signal: AbortSignal.timeout(3000),
        });
        if (statusRes.ok) {
          socketStatus = (await statusRes.json().catch(() => null)) as BaileysSocketStatus | null;
        }
      } else {
        baileysError = `Baileys /health merespons HTTP ${healthRes.status}`;
      }
    } catch (err: unknown) {
      baileysLatencyMs = Date.now() - start;
      baileysError = err instanceof Error ? err.message : 'Baileys server tidak dapat dijangkau';
    }

    const mem = process.memoryUsage();
    const webStatus = {
      online: true,
      port: Number(process.env.PORT || 3000),
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      checkedAt: new Date().toISOString(),
    };

    const baileysStatus = {
      online: baileysOnline,
      url: baileysUrl,
      latencyMs: baileysLatencyMs,
      error: baileysError,
      waConnectionState: socketStatus?.status || (baileysOnline ? 'unknown' : 'offline'),
      userInfo: socketStatus?.userInfo || null,
      baileysVersion: socketStatus?.baileysVersion || '-',
      inboundMessagesCount: socketStatus?.inboundMessagesCount ?? 0,
      contactsSyncedCount: socketStatus?.contactsSyncedCount ?? 0,
      reconnection: socketStatus?.reconnection || null,
      recentLogs: (socketStatus?.logs || []).slice(0, 20),
    };

    return NextResponse.json({
      success: true,
      data: {
        bothOnline: webStatus.online && baileysStatus.online,
        web: webStatus,
        baileys: baileysStatus,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memeriksa status server.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
