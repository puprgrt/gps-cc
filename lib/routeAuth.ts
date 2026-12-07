import { auth } from '@/auth';
import { NextResponse } from 'next/server';

export type AppRole = 'super_admin' | 'admin' | 'operator' | 'viewer';

export async function requireApiRole(allowedRoles: AppRole[]) {
  const session = await auth();
  const user = session?.user as
    | ({ id?: string; role?: string; bidang?: string; email?: string | null })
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
