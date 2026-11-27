import { POST as handleProviderWebhook } from '@/app/api/webhooks/payment/[provider]/route';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const headers = new Headers(request.headers);
  if (token) {
    headers.set('x-mayar-token', token);
  }
  const forwardedReq = new Request(request.url, {
    method: request.method,
    headers,
    body: request.body,
    // @ts-expect-error duplex is required by Node fetch when forwarding body stream
    duplex: 'half',
  });
  return handleProviderWebhook(forwardedReq, {
    params: Promise.resolve({ provider: 'mayar' }),
  });
}
