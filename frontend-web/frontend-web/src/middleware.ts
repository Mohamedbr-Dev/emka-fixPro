import { NextResponse, type NextRequest } from 'next/server';

// Where this app forwards /django to the API itself (Vercel), the API sees every
// visitor coming from this app's few addresses. It names the visitor instead, with
// a secret the API shares, so that limits on login attempts apply to each visitor.
export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  // never pass on what the visitor claims
  headers.delete('x-emka-proxy');
  headers.delete('x-emka-client-ip');
  const secret = process.env.WEB_PROXY_SECRET;
  // Vercel replaces these headers with the address it was reached from.
  const visitor = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (secret && visitor) {
    headers.set('x-emka-proxy', secret);
    headers.set('x-emka-client-ip', visitor);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/django/:path*' };
