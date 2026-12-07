import { timingSafeEqual } from 'node:crypto';
import { auth } from '@/auth';
import { NextResponse } from 'next/server';

export type AppRole = 'super_admin' | 'admin' | 'operator' | 'viewer';

export async function requireApiRole(allowedRoles: AppRole[]) {
  const session = await auth();
  const user = session?.user as
    | ({ id?: string; role?: string; bidang?: string; email?: string | null; nip?: string; sipekaRole?: string; sipekaUserId?: string; sipekaInstansiNpsn?: string })
    | undefined;

  if (!user?.id) {
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: 'Autentikasi diperlukan.' },
        { status: 401 }
      ),
    };
  }

  const role = (user.role || 'viewer') as AppRole;
  if (!allowedRoles.includes(role)) {
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: 'Anda tidak memiliki hak akses untuk tindakan ini.' },
        { status: 403 }
      ),
    };
  }

  return { user: { ...user, role }, response: null };
}

export function isConfiguredSecret(value: string | undefined, minimumLength = 24): value is string {
  return Boolean(value && value.length >= minimumLength && !/(replace|example|changeme|your_)/i.test(value));
}

export function verifyWebhookToken(
  request: Request,
  environmentVariable: 'PSIC_WEBHOOK_TOKEN' | 'CHATWOOT_WEBHOOK_TOKEN'
) {
  const expected = process.env[environmentVariable];
  if (!isConfiguredSecret(expected)) {
    return NextResponse.json(
      { success: false, error: 'Secret webhook belum dikonfigurasi di server.' },
      { status: 503 }
    );
  }

  const authorization = request.headers.get('authorization') || '';
  const provided = request.headers.get('x-webhook-token') ||
    (authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(provided, 'utf8');
  const valid = expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer);

  if (!valid) {
    return NextResponse.json(
      { success: false, error: 'Token webhook tidak valid.' },
      { status: 401 }
    );
  }
  return null;
}

export async function requireSipekaRole(
  expectedRole: string,
  allowedGpsRoles: AppRole[] = ['super_admin', 'admin', 'operator']
) {
  const access = await requireApiRole(allowedGpsRoles);
  if (access.response) return access;

  if (!access.user?.nip || access.user.sipekaRole !== expectedRole) {
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: 'Identitas dan jabatan SIPEKA belum terverifikasi melalui SSO.' },
        { status: 403 }
      ),
    };
  }

  return access;
}

export function verifyBearerSecret(request: Request, environmentVariable: 'CRON_SECRET') {
  const expected = process.env[environmentVariable];
  if (!isConfiguredSecret(expected)) {
    return NextResponse.json(
      { success: false, error: 'Secret endpoint belum dikonfigurasi.' },
      { status: 503 }
    );
  }
  const authorization = request.headers.get('authorization') || '';
  const provided = request.headers.get('x-cron-secret') ||
    (authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(provided, 'utf8');
  if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
    return NextResponse.json({ success: false, error: 'Token endpoint tidak valid.' }, { status: 401 });
  }
  return null;
}
