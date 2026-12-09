import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import crypto from 'crypto';
import {
  AdminRole,
  AdminTeamMember,
  DEFAULT_ADMIN_EMAIL,
  getAdminTeamConfig,
  hashPassword,
  sanitizeMemberForClient,
  saveAdminTeamConfig,
} from '@/lib/adminTeam';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function isAuthenticatedAdmin() {
  const cookieStore = await cookies();
  return Boolean(verifyAdminSessionToken(cookieStore.get('whereisit_admin_session')?.value));
}

export async function GET() {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const config = await getAdminTeamConfig();
    return NextResponse.json({
      success: true,
      data: {
        members: config.members.map(sanitizeMemberForClient),
        hasCustomMasterPassword: Boolean(config.masterPasswordHash),
        defaultEmail: DEFAULT_ADMIN_EMAIL,
        updatedAt: config.updatedAt,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat daftar tim admin' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const role: AdminRole = ['OWNER', 'ADMIN', 'STAFF'].includes(body.role)
      ? body.role
      : 'ADMIN';
    const password = String(body.password || '').trim();
    const notes = String(body.notes || '').trim();

    if (!name || !email || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Nama dan alamat email valid wajib diisi.' },
        { status: 400 }
      );
    }

    const config = await getAdminTeamConfig();
    if (config.members.some((m) => m.email.trim().toLowerCase() === email)) {
      return NextResponse.json(
        { success: false, error: `Email ${email} sudah terdaftar di tim admin.` },
        { status: 409 }
      );
    }

    const newMember: AdminTeamMember = {
      id: `tm-${crypto.randomBytes(4).toString('hex')}`,
      name,
      email,
      role,
      active: true,
      ...(password ? { passwordHash: hashPassword(password) } : {}),
      ...(notes ? { notes } : {}),
      createdAt: new Date().toISOString(),
    };

    const saved = await saveAdminTeamConfig({
      ...config,
      members: [...config.members, newMember],
    });

    return NextResponse.json({
      success: true,
      data: {
        member: sanitizeMemberForClient(newMember),
        members: saved.members.map(sanitizeMemberForClient),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal menambahkan anggota tim' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const config = await getAdminTeamConfig();

    // Action A: Change master password
    if (body.action === 'change_master_password') {
      const newPassword = String(body.newPassword || '').trim();
      if (newPassword.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password baru minimal 6 karakter.' },
          { status: 400 }
        );
      }
      await saveAdminTeamConfig({
        ...config,
        masterPasswordHash: hashPassword(newPassword),
      });
      return NextResponse.json({
        success: true,
        message: 'Password Master Admin berhasil diperbarui!',
      });
    }

    // Action B: Update team member (role, active, name, notes, or reset password)
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID anggota wajib diisi.' }, { status: 400 });
    }

    const target = config.members.find((m) => m.id === id);
    if (!target) {
      return NextResponse.json({ success: false, error: 'Anggota tidak ditemukan.' }, { status: 404 });
    }

    const newPass = String(body.newPassword || '').trim();
    if (body.newPassword !== undefined && newPass.length > 0 && newPass.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password baru minimal 6 karakter.' },
        { status: 400 }
      );
    }

    const updatedMembers = config.members.map((m) => {
      if (m.id !== id) return m;
      return {
        ...m,
        ...(body.name !== undefined ? { name: String(body.name).trim() || m.name } : {}),
        ...(body.role !== undefined && ['OWNER', 'ADMIN', 'STAFF'].includes(body.role)
          ? { role: body.role as AdminRole }
          : {}),
        ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
        ...(body.notes !== undefined ? { notes: String(body.notes).trim() } : {}),
        ...(newPass ? { passwordHash: hashPassword(newPass) } : {}),
      };
    });

    const saved = await saveAdminTeamConfig({
      ...config,
      members: updatedMembers,
    });

    return NextResponse.json({
      success: true,
      data: {
        members: saved.members.map(sanitizeMemberForClient),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memperbarui anggota tim' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID anggota wajib diisi.' }, { status: 400 });
    }

    const config = await getAdminTeamConfig();
    const target = config.members.find((m) => m.id === id);
    if (!target) {
      return NextResponse.json({ success: false, error: 'Anggota tidak ditemukan.' }, { status: 404 });
    }
    if (target.email.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase()) {
      return NextResponse.json(
        { success: false, error: 'Akun Owner utama tidak dapat dihapus.' },
        { status: 400 }
      );
    }

    const saved = await saveAdminTeamConfig({
      ...config,
      members: config.members.filter((m) => m.id !== id),
    });

    return NextResponse.json({
      success: true,
      data: {
        members: saved.members.map(sanitizeMemberForClient),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal menghapus anggota tim' },
      { status: 500 }
    );
  }
}
