import crypto from 'crypto';
import { getResolvedSupabaseServerClient } from '@/lib/supabaseServer';
import { normalizePhoneDigits } from '@/lib/customerAuth';

export interface CustomerNotification {
  id: string;
  email: string;
  phone?: string;
  orderNumber: string;
  status: string;
  title: string;
  message: string;
  trackingNumber?: string;
  courier?: string;
  read: boolean;
  createdAt: string;
}

interface NotificationStore {
  items: CustomerNotification[];
  updatedAt: string;
}

export function getStatusCopy(
  status: string,
  trackingNumber?: string,
  courier?: string
): { title: string; message: string } {
  const resiText =
    trackingNumber || courier
      ? ` (${[courier, trackingNumber ? `Resi: ${trackingNumber}` : ''].filter(Boolean).join(' — ')})`
      : '';

  const map: Record<string, { title: string; message: string }> = {
    'Dibayar — Data Belum Lengkap': {
      title: 'Pembayaran Diterima!',
      message: 'Pembayaran kamu sudah terverifikasi. Tim kami akan segera memproses data pesananmu.',
    },
    'Proses Desain': {
      title: 'Data Diterima — Dalam Proses Desain',
      message: 'Pembayaran & data rute Strava kamu sudah diterima! Tim desain kami sedang membuatkan desain 2D keychain kamu.',
    },
    'Data Diterima — Menunggu Konfirmasi Desain': {
      title: 'Desain Siap — Menunggu Konfirmasi Kamu',
      message: 'Preview desain 2D keychain kamu sudah diupload! Silakan cek di Dashboard dan klik Konfirmasi agar segera masuk cetak 3D.',
    },
    'Desain Dikonfirmasi': {
      title: 'Desain 3D Siap Cetak',
      message: 'Desain 3D kamu sudah fix dan masuk jadwal antrian produksi studio.',
    },
    'Antri Produksi': {
      title: 'Masuk Antrian Cetak 3D',
      message: 'Pesanan kamu sudah masuk antrian mesin 3D printer WhereIsIt Studio.',
    },
    'Produksi': {
      title: 'Pesanan Sedang Dicetak!',
      message: 'Kabar baik! Keychain 3D custom kamu sedang dalam proses cetak di workshop kami.',
    },
    'QC / Finishing': {
      title: 'Tahap QC & Finishing',
      message: 'Proses cetak selesai! Pesanan kamu sedang dicek kualitasnya, dirapikan, dan dipasang ring.',
    },
    'Packing': {
      title: 'Pesanan Sedang Dikemas',
      message: 'Pesanan kamu lolos QC dan sedang dikemas rapi sebelum diserahkan ke kurir.',
    },
    'Siap Kirim': {
      title: 'Paket Siap Dikirim',
      message: `Paket kamu sudah selesai dikemas dan siap dijemput kurir${resiText}.`,
    },
    'Dikirim': {
      title: 'Paket Dalam Pengiriman!',
      message: `Pesanan kamu sudah dikirim dan sedang dalam perjalanan menuju alamatmu${resiText}.`,
    },
    'Selesai': {
      title: 'Pesanan Selesai',
      message: 'Pesanan kamu telah selesai. Terima kasih sudah mempercayakan WhereIsIt Studio!',
    },
    'Batal': {
      title: 'Pesanan Dibatalkan',
      message: 'Status pesanan kamu telah diperbarui menjadi Dibatalkan.',
    },
    'PROCESSING': {
      title: 'Pesanan Sedang Diproses',
      message: 'Pembayaran diterima dan pesanan toko kamu sedang diproses oleh tim studio.',
    },
    'PRINTING': {
      title: 'Pesanan Sedang Dicetak 3D',
      message: 'Pesanan kamu sedang dalam proses produksi 3D print di workshop kami.',
    },
    'SHIPPED': {
      title: 'Pesanan Sudah Dikirim!',
      message: `Paket kamu sudah diserahkan ke kurir dan dalam perjalanan${resiText}.`,
    },
    'DELIVERED': {
      title: 'Pesanan Selesai & Diterima',
      message: 'Pesanan kamu sudah sampai. Terima kasih sudah berbelanja di WhereIsIt Studio!',
    },
    'CANCELLED': {
      title: 'Pesanan Dibatalkan',
      message: 'Pesanan kamu telah dibatalkan.',
    },
  };

  return (
    map[status] || {
      title: `Update Status: ${status}`,
      message: `Status pesanan kamu diperbarui menjadi "${status}"${resiText}.`,
    }
  );
}

export async function getAllCustomerNotifications(): Promise<CustomerNotification[]> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('store_settings')
      .select('data')
      .eq('id', 'customer_notifications')
      .maybeSingle();
    if (!error && data?.data) {
      const parsed = data.data as Partial<NotificationStore>;
      if (Array.isArray(parsed.items)) return parsed.items;
    }
  } catch {}
  return [];
}

async function saveAllCustomerNotifications(items: CustomerNotification[]): Promise<void> {
  const supabase = await getResolvedSupabaseServerClient();
  if (!supabase) return;
  const now = new Date().toISOString();
  const trimmed = items.slice(0, 250);
  await supabase
    .from('store_settings')
    .upsert(
      {
        id: 'customer_notifications',
        data: { items: trimmed, updatedAt: now },
        updated_at: now,
      },
      { onConflict: 'id' }
    )
    .then(() => {}, () => {});
}

export async function pushCustomerNotification(input: {
  email?: string;
  phone?: string;
  orderNumber: string;
  status: string;
  trackingNumber?: string;
  courier?: string;
  customTitle?: string;
  customMessage?: string;
}): Promise<CustomerNotification | null> {
  const email = String(input.email || '').trim().toLowerCase();
  const phone = normalizePhoneDigits(input.phone);
  if (!email && !phone) return null;

  const copy = getStatusCopy(input.status, input.trackingNumber, input.courier);
  const item: CustomerNotification = {
    id: `ntf-${crypto.randomBytes(5).toString('hex')}`,
    email,
    phone,
    orderNumber: input.orderNumber,
    status: input.status,
    title: input.customTitle || copy.title,
    message: input.customMessage || copy.message,
    trackingNumber: input.trackingNumber || '',
    courier: input.courier || '',
    read: false,
    createdAt: new Date().toISOString(),
  };

  const existing = await getAllCustomerNotifications();
  await saveAllCustomerNotifications([item, ...existing]);
  return item;
}

export async function getNotificationsForUser(email: string, phone?: string): Promise<CustomerNotification[]> {
  const all = await getAllCustomerNotifications();
  const normEmail = email.trim().toLowerCase();
  const normPhone = normalizePhoneDigits(phone);

  return all.filter((n) => {
    if (normEmail && n.email && n.email.trim().toLowerCase() === normEmail) return true;
    if (normPhone && normPhone.length >= 9 && n.phone && normalizePhoneDigits(n.phone) === normPhone) {
      return true;
    }
    return false;
  });
}

export async function markNotificationsReadForUser(
  email: string,
  phone?: string,
  notificationId?: string
): Promise<void> {
  const all = await getAllCustomerNotifications();
  const normEmail = email.trim().toLowerCase();
  const normPhone = normalizePhoneDigits(phone);

  const updated = all.map((n) => {
    const isOwner =
      (normEmail && n.email && n.email.trim().toLowerCase() === normEmail) ||
      (normPhone && normPhone.length >= 9 && n.phone && normalizePhoneDigits(n.phone) === normPhone);
    if (!isOwner) return n;
    if (notificationId && n.id !== notificationId) return n;
    return { ...n, read: true };
  });

  await saveAllCustomerNotifications(updated);
}
