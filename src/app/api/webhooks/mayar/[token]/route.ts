import { handleGatewayWebhook } from '@/app/api/webhooks/payment/[provider]/route';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  return handleGatewayWebhook('mayar', request, token);
}
