import type { APIRoute } from 'astro';
import { getDb, hasDatabaseConfig } from '@/db';
import {
  attemptLogin,
  getClientIp,
  isSecureRequest,
  setSessionCookie,
} from '@/lib/auth';

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const runtimeEnv = locals.runtime?.env;

  if (!hasDatabaseConfig(runtimeEnv)) {
    return new Response(
      JSON.stringify({ error: 'Base de datos no configurada en este entorno.' }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }

  let correo = '';
  let password = '';

  const contentType = request.headers.get('content-type') ?? '';
  try {
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as Record<string, unknown>;
      correo = typeof body.correo === 'string' ? body.correo : '';
      password = typeof body.password === 'string' ? body.password : '';
    } else {
      const formData = await request.formData();
      correo = String(formData.get('correo') ?? '');
      password = String(formData.get('password') ?? '');
    }
  } catch {
    return new Response(JSON.stringify({ error: 'Solicitud de inicio de sesión no válida.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  if (!correo.trim() || !password) {
    return new Response(
      JSON.stringify({ error: 'Ingresa tu correo electrónico y contraseña.' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }

  try {
    const db = getDb(runtimeEnv);
    const ip = getClientIp(request);
    const result = await attemptLogin(db, runtimeEnv, ip, correo, password);

    if (result.status === 'bloqueado') {
      return new Response(
        JSON.stringify({ error: 'Demasiados intentos. Espera 15 minutos.' }),
        { status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    if (result.status === 'invalido') {
      return new Response(JSON.stringify({ error: 'Correo o contraseña incorrectos.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    setSessionCookie(cookies, result.token, isSecureRequest(request));
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (error) {
    console.error('Error en login:', error);
    return new Response(
      JSON.stringify({ error: 'No se pudo iniciar sesión en este momento.' }),
      { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};
