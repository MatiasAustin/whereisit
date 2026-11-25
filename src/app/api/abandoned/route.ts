import { NextResponse } from 'next/server';
import { getAbandonedCheckouts, updateAbandonedStatus } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const abandoned = await getAbandonedCheckouts();
    return NextResponse.json({ success: true, data: abandoned });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to fetch abandoned checkouts' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, recoveryStatus } = body;
    if (!id || !recoveryStatus) {
      return NextResponse.json({ success: false, error: 'ID and recoveryStatus are required' }, { status: 400 });
    }
    const ok = await updateAbandonedStatus(id, recoveryStatus);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Abandoned checkout not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: 'Recovery status updated' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Failed to update abandoned checkout' }, { status: 500 });
  }
}
