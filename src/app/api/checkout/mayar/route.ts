import { POST as handleUnifiedCheckout } from '@/app/api/payments/checkout/route';

export async function POST(request: Request) {
  return handleUnifiedCheckout(request);
}
