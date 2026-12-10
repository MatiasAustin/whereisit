import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

const ALLOWED_VIDEO_MIMES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
];

const VIDEO_BUCKET = 'studio-videos';

/**
 * POST /api/upload/video
 * Issues a Supabase Storage Signed Upload URL so the browser can upload
 * MP4 / WebM / MOV videos (up to 50MB) directly to Supabase Storage
 * without hitting Vercel's 4.5MB serverless body limit.
 */
export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Admin session required' }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));
    const rawName = String(body.filename || 'video.mp4');
    const contentType = String(body.contentType || 'video/mp4').toLowerCase();
    const fileSize = Number(body.fileSize || 0);

    const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB
    if (fileSize > MAX_VIDEO_SIZE) {
      return NextResponse.json(
        { success: false, error: 'Ukuran video maksimal 50MB. Kompres video terlebih dahulu.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_VIDEO_MIMES.includes(contentType) && !contentType.startsWith('video/')) {
      return NextResponse.json(
        { success: false, error: 'Format video harus MP4, WebM, atau MOV.' },
        { status: 400 }
      );
    }

    const supabase = await getResolvedSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        {
          success: false,
          error: 'Supabase Storage belum terhubung. Hubungkan Supabase di Pengaturan > Database.',
        },
        { status: 400 }
      );
    }

    const extMatch = rawName.toLowerCase().match(/\.(mp4|webm|mov|m4v)$/);
    const ext = extMatch ? extMatch[1] : contentType === 'video/webm' ? 'webm' : 'mp4';
    const filePath = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    // Ensure public video bucket exists
    const ensureBucket = async () => {
      try {
        await supabase.storage.createBucket(VIDEO_BUCKET, {
          public: true,
          fileSizeLimit: MAX_VIDEO_SIZE,
          allowedMimeTypes: ALLOWED_VIDEO_MIMES,
        });
      } catch {
        // Ignore if bucket already exists
      }
    };

    let { data, error } = await supabase.storage
      .from(VIDEO_BUCKET)
      .createSignedUploadUrl(filePath);

    if (
      error &&
      (error.message?.toLowerCase().includes('not found') ||
        error.message?.toLowerCase().includes('bucket') ||
        (error as any).statusCode === '404')
    ) {
      await ensureBucket();
      const retry = await supabase.storage
        .from(VIDEO_BUCKET)
        .createSignedUploadUrl(filePath);
      data = retry.data;
      error = retry.error;
    }

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { success: false, error: error?.message || 'Gagal membuat URL upload video Supabase.' },
        { status: 500 }
      );
    }

    const { data: publicData } = supabase.storage.from(VIDEO_BUCKET).getPublicUrl(filePath);

    return NextResponse.json({
      success: true,
      signedUrl: data.signedUrl,
      token: data.token,
      path: data.path || filePath,
      publicUrl: publicData.publicUrl,
      contentType,
    });
  } catch (err: any) {
    console.error('POST /api/upload/video error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Terjadi kesalahan saat menyiapkan upload video.' },
      { status: 500 }
    );
  }
}
