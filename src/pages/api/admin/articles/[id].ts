import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { articulos } from '@/db/schema';
import { getArticleById } from '@/lib/articles';
import {
  ARTICULO_CONTENIDO_MAX,
  ARTICULO_RESUMEN_MAX,
  ARTICULO_TITULO_MAX,
  calculateReadingMinutes,
  isValidTiptapDoc,
  renderTiptapJsonToSafeHtml,
  sanitizeText,
  stripHtmlToPlainText,
} from '@/lib/articles-content';
import { deleteImageFromCloudinary } from '@/lib/cloudinary';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function isValidHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const PUT: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) return jsonResponse({ error: 'No autorizado.' }, 401);

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: 'ID de artículo no válido.' }, 400);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON no válido.' }, 400);
  }

  const runtimeEnv = locals.runtime?.env;
  const db = getDb(runtimeEnv);
  const anterior = await getArticleById(db, id);
  if (!anterior) {
    return jsonResponse({ error: 'El artículo ya no está disponible.' }, 404);
  }

  const accion = typeof body.accion === 'string' ? body.accion : '';
  if (
    (anterior.publicado && accion !== 'guardar') ||
    (!anterior.publicado && accion !== 'borrador' && accion !== 'publicar')
  ) {
    return jsonResponse({ error: 'La acción no corresponde al estado del artículo.' }, 400);
  }

  const publicar = accion === 'publicar' || anterior.publicado;
  const titulo = sanitizeText(typeof body.titulo === 'string' ? body.titulo : '');
  const resumen = sanitizeText(typeof body.resumen === 'string' ? body.resumen : '');
  const contenidoJson = body.contenidoJson;
  const imagenRaw = typeof body.imagen === 'string' ? body.imagen.trim() : '';
  const imagenPublicId =
    typeof body.imagenPublicId === 'string' && body.imagenPublicId.trim()
      ? body.imagenPublicId.trim()
      : null;

  const errores: Record<string, string> = {};

  if (!titulo) {
    errores.titulo = 'Título: este campo es obligatorio.';
  } else if (titulo.length > ARTICULO_TITULO_MAX) {
    errores.titulo = `Título: el máximo es ${ARTICULO_TITULO_MAX} caracteres.`;
  }

  if (resumen.length > ARTICULO_RESUMEN_MAX) {
    errores.resumen = `Resumen: el máximo es ${ARTICULO_RESUMEN_MAX} caracteres.`;
  }

  const safeDoc = isValidTiptapDoc(contenidoJson)
    ? contenidoJson
    : { type: 'doc', content: [] };
  const contenidoHtml = renderTiptapJsonToSafeHtml(safeDoc);
  const plainText = stripHtmlToPlainText(contenidoHtml);

  if (contenidoHtml.length > ARTICULO_CONTENIDO_MAX) {
    errores.contenido = `Contenido: el máximo es ${ARTICULO_CONTENIDO_MAX} caracteres.`;
  }

  const imagen = imagenRaw && isValidHttpsUrl(imagenRaw) ? imagenRaw : null;
  if (imagenRaw && !imagen) {
    errores.imagen = 'La URL de la imagen destacada debe ser HTTPS válida.';
  }

  if (publicar) {
    if (!plainText) {
      errores.contenido = 'Contenido: escribe texto antes de publicar.';
    }
    if (!imagen) {
      errores.imagen = 'Selecciona una imagen destacada antes de publicar.';
    }
  }

  if (Object.keys(errores).length > 0) {
    return jsonResponse({ errores }, 422);
  }

  try {
    const now = new Date();
    const shouldSetFirstPublishedAt = !anterior.publicado && accion === 'publicar';
    const nextPublicId = imagen ? imagenPublicId : null;

    await db
      .update(articulos)
      .set({
        titulo,
        resumen,
        minutosLectura: calculateReadingMinutes(contenidoHtml),
        contenidoJson: safeDoc,
        contenidoHtml,
        imagen,
        imagenPublicId: nextPublicId,
        publicado: publicar,
        publicadoEn: shouldSetFirstPublishedAt ? now : anterior.publicadoEn,
        actualizadoEn: now,
      })
      .where(eq(articulos.articuloId, id));

    if (anterior.imagenPublicId && anterior.imagenPublicId !== nextPublicId) {
      await deleteImageFromCloudinary(anterior.imagenPublicId, runtimeEnv);
    }

    return jsonResponse({
      ok: true,
      articuloId: id,
      slug: anterior.slug,
      publicado: publicar,
      mensaje:
        accion === 'publicar'
          ? 'El artículo se publicó correctamente.'
          : accion === 'borrador'
            ? 'El borrador se actualizó correctamente.'
            : 'Los cambios se guardaron correctamente.',
    });
  } catch (error) {
    console.error('Error al actualizar artículo:', error);
    return jsonResponse({ error: 'No se pudieron guardar los cambios.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return jsonResponse({ error: 'No autorizado.' }, 401);

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: 'ID de artículo no válido.' }, 400);
  }

  const runtimeEnv = locals.runtime?.env;
  const db = getDb(runtimeEnv);
  const existing = await getArticleById(db, id);
  if (!existing) {
    return jsonResponse({ error: 'El artículo ya no está disponible.' }, 404);
  }

  try {
    await db.delete(articulos).where(eq(articulos.articuloId, id));
    if (existing.imagenPublicId) {
      await deleteImageFromCloudinary(existing.imagenPublicId, runtimeEnv);
    }
    return jsonResponse({ ok: true, mensaje: 'El artículo se eliminó correctamente.' });
  } catch (error) {
    console.error('Error al eliminar artículo:', error);
    return jsonResponse({ error: 'No se pudo eliminar el artículo.' }, 500);
  }
};
