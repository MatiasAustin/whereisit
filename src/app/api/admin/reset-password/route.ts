import { NextResponse } from 'next/server';
import { getAdminTeamConfig, hashPassword, saveAdminTeamConfig } from '@/lib/adminTeam';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body.action || 'request_reset');

    // Step 1: Request reset password email via Supabase Auth (for registered team email)
    if (action === 'request_reset') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return NextResponse.json(
          { success: false, error: 'Masukkan alamat email yang valid.' },
          { status: 400 }
        );
      }

      const config = await getAdminTeamConfig();
      const member = config.members.find(
        (m) => m.email.trim().toLowerCase() === email && m.active
      );

      if (!member) {
        // Neutral response to prevent admin email enumeration
        return NextResponse.json({
          success: true,
          message:
            'Jika email terdaftar sebagai Tim Admin aktif, link reset password telah dikirim ke Inbox/Spam.',
        });
      }

      const supabase = await getResolvedSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          {
            success: false,
            error: 'Supabase Auth belum terkonfigurasi. Hubungi Owner untuk reset password manual di Pengaturan → Tim & Akses Admin.',
          },
          { status: 503 }
        );
      }

      // SECURITY: Always use trusted canonical site URL, never raw Origin header
      const trustedOrigin = (
        process.env.NEXT_PUBLIC_SITE_URL || 'https://www.whereisitofc.store'
      ).replace(/\/+$/, '');

      // Ensure user exists in Supabase Auth so recovery email can be sent (gratis via Supabase Auth)
      await supabase.auth.admin
        .createUser({
          email,
          email_confirm: true,
          user_metadata: { full_name: member.name, role: member.role },
        })
        .catch(() => {});

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${trustedOrigin}/admin?reset=1`,
      });

      if (error) {
        return NextResponse.json(
          {
            success: false,
            error:
              error.message ||
              'Gagal mengirim email reset password. Kamu juga bisa minta Owner mereset password langsung dari menu Tim & Akses Admin.',
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Link reset password sudah dikirim ke ${email}. Cek Inbox atau folder Spam, lalu klik tautan untuk buat password baru.`,
      });
    }

    // Step 2: Complete password reset using verified Supabase recovery access_token
    if (action === 'complete_reset') {
      const accessToken = String(body.accessToken || '').trim();
      const newPassword = String(body.newPassword || '').trim();

      if (!accessToken) {
        return NextResponse.json(
          { success: false, error: 'Token reset tidak ditemukan atau sudah kedaluwarsa.' },
          { status: 400 }
        );
      }
      if (newPassword.length < 6) {
        return NextResponse.json(
          { success: false, error: 'Password baru minimal 6 karakter.' },
          { status: 400 }
        );
      }

      const supabase = await getResolvedSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { success: false, error: 'Supabase belum terkonfigurasi.' },
          { status: 503 }
        );
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(accessToken);
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { success: false, error: 'Link reset password tidak valid atau sudah kedaluwarsa.' },
          { status: 401 }
        );
      }

      const verifiedEmail = userData.user.email.trim().toLowerCase();
      const config = await getAdminTeamConfig();
      const matched = config.members.find(
        (m) => m.email.trim().toLowerCase() === verifiedEmail
      );

      if (!matched) {
        return NextResponse.json(
          { success: false, error: 'Email tidak terdaftar di Tim Admin.' },
          { status: 403 }
        );
      }

      const hashed = hashPassword(newPassword);
      const updatedMembers = config.members.map((m) =>
        m.id === matched.id ? { ...m, passwordHash: hashed } : m
      );

      await saveAdminTeamConfig({
        ...config,
        members: updatedMembers,
        ...(matched.role === 'OWNER' ? { masterPasswordHash: hashed } : {}),
      });

      return NextResponse.json({
        success: true,
        message: 'Password berhasil direset! Silakan login dengan password baru.',
      });
    }

    return NextResponse.json({ success: false, error: 'Action tidak dikenal.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memproses reset password' },
      { status: 500 }
    );
  }
}
