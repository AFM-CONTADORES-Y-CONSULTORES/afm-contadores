import type { APIRoute } from 'astro';
import { clearSessionCookie, isSecureRequest } from '@/lib/auth';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  clearSessionCookie(cookies, isSecureRequest(request));

  const accept = request.headers.get('accept') ?? '';
  if (accept.includes('application/json')) {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  return redirect('/admin/login');
};
