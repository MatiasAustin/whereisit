import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminAuth';
import {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function requireAdmin() {
  const cookieStore = await cookies();
  const session = cookieStore.get('whereisit_admin_session');
  return Boolean(verifyAdminSessionToken(session?.value));
}

export async function GET() {
  try {
    const collections = await getCollections();
    return NextResponse.json({ success: true, data: collections });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch collections' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json({ success: false, error: 'Nama koleksi wajib diisi' }, { status: 400 });
    }
    const created = await createCollection({
      name: String(body.name),
      slug: body.slug ? String(body.slug) : undefined,
      description: body.description ? String(body.description) : '',
      image: body.image ? String(body.image) : '',
      status: body.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
    });
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to create collection' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }
    const updated = await updateCollection(id, updates);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Collection not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update collection' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID is required' }, { status: 400 });
    }
    await deleteCollection(id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to delete collection' }, { status: 500 });
  }
}
