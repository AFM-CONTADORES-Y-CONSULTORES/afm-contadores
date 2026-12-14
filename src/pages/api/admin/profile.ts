import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { sitioConfig, usuarios } from '@/db/schema';
import { isSecureRequest, setSessionCookie, signSessionToken } from '@/lib/auth';
import {
  deleteImageFromCloudinary,
  isCloudinaryConfigured,
  uploadImageToCloudinary,
  validateImageFile,
} from '@/lib/cloudinary';
import { hashPassword, verifyPassword } from '@/lib/password';
import { sanitizeText } from '@/lib/articles-content';

const ADMIN_NOMBRE_MAX = 100;
const ADMIN_CORREO_MAX = 150;
const ADMIN_TELEFONO_MAX = 25;
const ADMIN_PASSWORD_MIN = 12;
const ADMIN_PASSWORD_MAX = 128;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const user = locals.user;
  if (!user) return jsonResponse({ error: 'No autorizado.' }, 401);

  const runtimeEnv = locals.runtime?.env;
  const db = getDb(runtimeEnv);
  const contentType = request.headers.get('content-type') ?? '';

  try {
    // Multipart: profile photo upload
    if (contentType.includes('multipart/form-data')) {
      if (!isCloudinaryConfigured(runtimeEnv)) {
        return jsonResponse(
          { error: 'Cloudinary no está configurado para subir fotografías.' },
          503,
        );
      }

      const formData = await request.formData();
      const file = formData.get('foto');
      if (!(file instanceof File)) {
        return jsonResponse({ error: 'Selecciona una imagen para actualizar tu fotografía.' }, 422);
      }

      const validationError = await validateImageFile(file);
      if (validationError) {
        return jsonResponse({ error: validationError }, 422);
      }

      const [current] = await db
        .select({ fotoPublicId: usuarios.fotoPublicId })
        .from(usuarios)
        .where(eq(usuarios.usuarioId, user.usuarioId))
        .limit(1);

      const uploaded = await uploadImageToCloudinary(file, 'perfil', runtimeEnv);

      await db
        .update(usuarios)
        .set({ foto: uploaded.url, fotoPublicId: uploaded.publicId })
        .where(eq(usuarios.usuarioId, user.usuarioId));

      if (current?.fotoPublicId && current.fotoPublicId !== uploaded.publicId) {
        await deleteImageFromCloudinary(current.fotoPublicId, runtimeEnv);
      }

      return jsonResponse({
        ok: true,
        foto: uploaded.url,
        mensaje: 'Tu fotografía de perfil se actualizó correctamente.',
      });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const accion = typeof body.accion === 'string' ? body.accion : '';

    if (accion === 'quitar_foto') {
      const [current] = await db
        .select({ fotoPublicId: usuarios.fotoPublicId })
        .from(usuarios)
        .where(eq(usuarios.usuarioId, user.usuarioId))
        .limit(1);

      await db
        .update(usuarios)
        .set({ foto: null, fotoPublicId: null })
        .where(eq(usuarios.usuarioId, user.usuarioId));

      if (current?.fotoPublicId) {
        await deleteImageFromCloudinary(current.fotoPublicId, runtimeEnv);
      }

      return jsonResponse({
        ok: true,
        foto: null,
        mensaje: 'Se eliminó tu fotografía de perfil.',
      });
    }

    if (accion === 'perfil') {
      const nombre = sanitizeText(typeof body.nombre === 'string' ? body.nombre : '');
      const correo = sanitizeText(
        typeof body.correo_contacto === 'string' ? body.correo_contacto : '',
      );
      const telefono = sanitizeText(
        typeof body.telefono_contacto === 'string' ? body.telefono_contacto : '',
      );

      const errores: Record<string, string> = {};
      if (!nombre) {
        errores.nombre = 'Ingresa tu nombre completo.';
      } else if (nombre.length > ADMIN_NOMBRE_MAX) {
        errores.nombre = `El nombre no debe superar ${ADMIN_NOMBRE_MAX} caracteres.`;
      }

      if (
        !correo ||
        correo.length > ADMIN_CORREO_MAX ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
      ) {
        errores.correo_contacto = 'Ingresa un correo electrónico válido.';
      }

      const digitosTel = telefono.replace(/\D+/g, '');
      if (
        !telefono ||
        telefono.length > ADMIN_TELEFONO_MAX ||
        !/^[0-9+\-\s()]+$/.test(telefono) ||
        digitosTel.length < 10 ||
        digitosTel.length > 15
      ) {
        errores.telefono_contacto = 'Ingresa un número de teléfono válido (10 a 15 dígitos).';
      }

      if (Object.keys(errores).length > 0) {
        return jsonResponse({ errores }, 422);
      }

      const now = new Date();
      await db
        .update(usuarios)
        .set({ nombre })
        .where(eq(usuarios.usuarioId, user.usuarioId));

      await db
        .insert(sitioConfig)
        .values([
          { clave: 'contacto_correo', valor: correo, actualizadoEn: now },
          { clave: 'contacto_telefono', valor: telefono, actualizadoEn: now },
        ])
        .onConflictDoUpdate({
          target: sitioConfig.clave,
          set: {
            valor: sitioConfig.valor,
            actualizadoEn: now,
          },
        });

      // Ensure each key gets its exact updated value on conflict
      await db
        .update(sitioConfig)
        .set({ valor: correo, actualizadoEn: now })
        .where(eq(sitioConfig.clave, 'contacto_correo'));
      await db
        .update(sitioConfig)
        .set({ valor: telefono, actualizadoEn: now })
        .where(eq(sitioConfig.clave, 'contacto_telefono'));

      return jsonResponse({
        ok: true,
        mensaje: 'La configuración se guardó correctamente.',
        datos: { nombre, correo_contacto: correo, telefono_contacto: telefono },
        actualizadoEn: now.toISOString(),
      });
    }

    if (accion === 'password') {
      const actual = typeof body.password_actual === 'string' ? body.password_actual : '';
      const nueva = typeof body.password_nueva === 'string' ? body.password_nueva : '';
      const confirmar = typeof body.password_confirmar === 'string' ? body.password_confirmar : '';

      const [account] = await db
        .select({ correo: usuarios.correo, passwordHash: usuarios.passwordHash })
        .from(usuarios)
        .where(eq(usuarios.usuarioId, user.usuarioId))
        .limit(1);

      if (!account) {
        return jsonResponse({ error: 'No se encontró la cuenta de administrador.' }, 404);
      }

      const errores: Record<string, string> = {};
      if (!actual || !(await verifyPassword(actual, account.passwordHash))) {
        errores.password_actual = 'La contraseña actual es incorrecta.';
      }
      if (nueva.length < ADMIN_PASSWORD_MIN) {
        errores.password_nueva = `La nueva contraseña debe tener al menos ${ADMIN_PASSWORD_MIN} caracteres.`;
      } else if (nueva.length > ADMIN_PASSWORD_MAX) {
        errores.password_nueva = `La nueva contraseña no debe superar ${ADMIN_PASSWORD_MAX} caracteres.`;
      } else if (nueva.toLowerCase() === account.correo.toLowerCase()) {
        errores.password_nueva = 'La nueva contraseña no puede ser igual a tu correo de acceso.';
      } else if (await verifyPassword(nueva, account.passwordHash)) {
        errores.password_nueva = 'La nueva contraseña debe ser diferente a la actual.';
      }

      if (nueva !== confirmar) {
        errores.password_confirmar = 'Las contraseñas nuevas no coinciden.';
      }

      if (Object.keys(errores).length > 0) {
        return jsonResponse({ errores }, 422);
      }

      const newHash = await hashPassword(nueva);
      await db
        .update(usuarios)
        .set({ passwordHash: newHash })
        .where(eq(usuarios.usuarioId, user.usuarioId));

      const freshToken = await signSessionToken(user.usuarioId, runtimeEnv);
      setSessionCookie(cookies, freshToken, isSecureRequest(request));

      return jsonResponse({
        ok: true,
        mensaje: 'Tu contraseña se actualizó correctamente.',
      });
    }

    return jsonResponse({ error: 'Acción no válida.' }, 400);
  } catch (error) {
    console.error('Error en /api/admin/profile:', error);
    return jsonResponse(
      { error: 'No se pudo completar la operación. Vuelve a intentarlo.' },
      500,
    );
  }
};
