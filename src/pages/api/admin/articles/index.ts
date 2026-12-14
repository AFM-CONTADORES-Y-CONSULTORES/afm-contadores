import type { APIRoute } from 'astro';
import { getDb } from '@/db';
import { insertArticleWithUniqueSlug } from '@/lib/articles';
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

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return jsonResponse({ error: 'No autorizado.' }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON no válido.' }, 400);
  }

  const accion = typeof body.accion === 'string' ? body.accion : '';
  if (accion !== 'borrador' && accion !== 'publicar') {
    return jsonResponse({ error: 'Acción no válida para crear artículo.' }, 400);
  }

  const publicar = accion === 'publicar';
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
    const db = getDb(locals.runtime?.env);
    const created = await insertArticleWithUniqueSlug(db, {
      usuarioId: user.usuarioId,
      titulo,
      resumen,
      minutosLectura: calculateReadingMinutes(contenidoHtml),
      contenidoJson: safeDoc,
      contenidoHtml,
      imagen,
      imagenPublicId: imagen ? imagenPublicId : null,
      publicado: publicar,
    });

    return jsonResponse(
      {
        ok: true,
        articuloId: created.articuloId,
        slug: created.slug,
        publicado: publicar,
        mensaje: publicar
          ? 'El artículo se publicó correctamente.'
          : 'El borrador se guardó correctamente.',
      },
      201,
    );
  } catch (error) {
    console.error('Error al crear artículo:', error);
    return jsonResponse({ error: 'No se pudo guardar el artículo.' }, 500);
  }
};
