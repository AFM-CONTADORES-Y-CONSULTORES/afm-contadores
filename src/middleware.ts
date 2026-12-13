import { defineMiddleware } from 'astro:middleware';
import { getDb, hasDatabaseConfig } from '@/db';
import {
  clearSessionCookie,
  getAuthenticatedUser,
  isSecureRequest,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

export const onRequest = defineMiddleware(async (context, next) => {
  const runtimeEnv = context.locals.runtime?.env;
  const pathname = context.url.pathname;
  context.locals.user = null;

  const hasCookie = Boolean(context.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (hasCookie && hasDatabaseConfig(runtimeEnv)) {
    try {
      const db = getDb(runtimeEnv);
      const user = await getAuthenticatedUser(db, context.cookies, runtimeEnv);
      if (user) {
        context.locals.user = user;
      } else {
        clearSessionCookie(context.cookies, isSecureRequest(context.request));
      }
    } catch (error) {
      console.error('Error al verificar sesión:', error);
    }
  }

  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isLoginPage = pathname === '/admin/login' || pathname === '/admin/login/';
  const isAdminApi = pathname.startsWith('/api/admin/');

  if (isAdminApi && !context.locals.user) {
    return new Response(JSON.stringify({ error: 'No autorizado. Inicia sesión para continuar.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  if (isAdminPage && !isLoginPage && !context.locals.user) {
    return context.redirect('/admin/login');
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (isAdminPage || isAdminApi) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'no-store');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
