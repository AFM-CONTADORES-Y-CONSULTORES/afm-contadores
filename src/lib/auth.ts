import { SignJWT, jwtVerify } from 'jose';
import type { AstroCookies } from 'astro';
import { and, count, eq, gt, lt } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import { loginIntentos, usuarios } from '@/db/schema';
import { requireEnvVar, type RuntimeEnv } from '@/lib/env';
import { verifyPassword } from '@/lib/password';

export const SESSION_COOKIE_NAME = 'afm_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_CLEANUP_MS = 24 * 60 * 60 * 1000; // 24 hours
const JWT_ISSUER = 'afmcontadores';
const JWT_AUDIENCE = 'admin';

// Dummy PBKDF2 hash used to equalize timing when email does not exist.
const DUMMY_HASH =
  'pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export interface AuthUser {
  usuarioId: number;
  nombre: string;
  correo: string;
  foto: string | null;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);

  return '0.0.0.0';
}

export function isSecureRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.protocol === 'https:') return true;
  return request.headers.get('x-forwarded-proto') === 'https';
}

function getSecretKey(runtimeEnv?: RuntimeEnv): Uint8Array {
  const secret = requireEnvVar(runtimeEnv, 'SESSION_SECRET');
  if (secret.length < 32) {
    throw new Error('SESSION_SECRET debe tener al menos 32 caracteres.');
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  usuarioId: number,
  runtimeEnv?: RuntimeEnv,
): Promise<string> {
  const key = getSecretKey(runtimeEnv);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(usuarioId))
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(key);
}

export async function verifySessionToken(
  token: string,
  runtimeEnv?: RuntimeEnv,
): Promise<number | null> {
  try {
    const key = getSecretKey(runtimeEnv);
    const { payload } = await jwtVerify(token, key, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const uid = Number(payload.sub);
    return Number.isInteger(uid) && uid > 0 ? uid : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  cookies: AstroCookies,
  token: string,
  secure: boolean,
): void {
  cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(cookies: AstroCookies, secure: boolean): void {
  cookies.delete(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  });
}

export async function isLoginBlocked(db: AppDatabase, ip: string): Promise<boolean> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS);
  const [row] = await db
    .select({ total: count() })
    .from(loginIntentos)
    .where(and(eq(loginIntentos.ip, ip), gt(loginIntentos.creadoEn, since)));
  return Number(row?.total ?? 0) >= LOGIN_MAX_ATTEMPTS;
}

export async function recordLoginFailure(db: AppDatabase, ip: string): Promise<void> {
  const cutoff = new Date(Date.now() - LOGIN_CLEANUP_MS);
  await db.delete(loginIntentos).where(lt(loginIntentos.creadoEn, cutoff));
  await db.insert(loginIntentos).values({ ip });
}

export async function clearLoginFailures(db: AppDatabase, ip: string): Promise<void> {
  await db.delete(loginIntentos).where(eq(loginIntentos.ip, ip));
}

export type LoginResult =
  | { status: 'ok'; usuarioId: number; token: string }
  | { status: 'bloqueado' }
  | { status: 'invalido' };

export async function attemptLogin(
  db: AppDatabase,
  runtimeEnv: RuntimeEnv | undefined,
  ip: string,
  correoInput: string,
  password: string,
): Promise<LoginResult> {
  if (await isLoginBlocked(db, ip)) {
    return { status: 'bloqueado' };
  }

  const correo = correoInput.trim().toLowerCase();
  const [user] = await db
    .select({
      usuarioId: usuarios.usuarioId,
      passwordHash: usuarios.passwordHash,
    })
    .from(usuarios)
    .where(eq(usuarios.correo, correo))
    .limit(1);

  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, DUMMY_HASH).then(() => false);

  if (!ok || !user) {
    await recordLoginFailure(db, ip);
    return { status: 'invalido' };
  }

  await clearLoginFailures(db, ip);
  const token = await signSessionToken(user.usuarioId, runtimeEnv);
  return { status: 'ok', usuarioId: user.usuarioId, token };
}

export async function getAuthenticatedUser(
  db: AppDatabase,
  cookies: AstroCookies,
  runtimeEnv?: RuntimeEnv,
): Promise<AuthUser | null> {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const usuarioId = await verifySessionToken(token, runtimeEnv);
  if (!usuarioId) return null;

  const [user] = await db
    .select({
      usuarioId: usuarios.usuarioId,
      nombre: usuarios.nombre,
      correo: usuarios.correo,
      foto: usuarios.foto,
    })
    .from(usuarios)
    .where(eq(usuarios.usuarioId, usuarioId))
    .limit(1);

  return user ?? null;
}
