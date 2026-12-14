import { and, asc, count, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import { articulos, usuarios } from '@/db/schema';
import { generateSlugBase } from '@/lib/articles-content';

export const DEFAULT_AUTHOR_NAME = 'AFM Contadores y Consultores';

export interface ArticleSummary {
  articuloId: number;
  usuarioId: number | null;
  titulo: string;
  slug: string;
  resumen: string;
  minutosLectura: number;
  imagen: string | null;
  imagenPublicId: string | null;
  publicado: boolean;
  publicadoEn: Date | null;
  creadoEn: Date;
  actualizadoEn: Date;
  autor: string;
  contenidoHtml?: string;
}

export interface ArticleDetail extends ArticleSummary {
  contenidoJson: unknown;
  contenidoHtml: string;
}

export type ArticleOrder = 'recientes' | 'antiguos' | 'titulo';
export type ArticleStateFilter = 'publicados' | 'borradores';

function randomSlugSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function listPublishedArticles(
  db: AppDatabase,
  limit = 50,
  excludeId = 0,
): Promise<ArticleSummary[]> {
  const safeLimit = Math.max(1, Math.min(50, limit));
  const whereClause =
    excludeId > 0
      ? and(eq(articulos.publicado, true), ne(articulos.articuloId, excludeId))
      : eq(articulos.publicado, true);

  const rows = await db
    .select({
      articuloId: articulos.articuloId,
      usuarioId: articulos.usuarioId,
      titulo: articulos.titulo,
      slug: articulos.slug,
      resumen: articulos.resumen,
      minutosLectura: articulos.minutosLectura,
      imagen: articulos.imagen,
      imagenPublicId: articulos.imagenPublicId,
      publicado: articulos.publicado,
      publicadoEn: articulos.publicadoEn,
      creadoEn: articulos.creadoEn,
      actualizadoEn: articulos.actualizadoEn,
      autor: sql<string>`COALESCE(${usuarios.nombre}, ${DEFAULT_AUTHOR_NAME})`,
      contenidoHtml: sql<string>`CASE WHEN ${articulos.resumen} = '' THEN ${articulos.contenidoHtml} ELSE '' END`,
    })
    .from(articulos)
    .leftJoin(usuarios, eq(usuarios.usuarioId, articulos.usuarioId))
    .where(whereClause)
    .orderBy(
      desc(sql`COALESCE(${articulos.publicadoEn}, ${articulos.creadoEn})`),
      desc(articulos.articuloId),
    )
    .limit(safeLimit);

  return rows;
}

export async function getPublishedArticleBySlug(
  db: AppDatabase,
  slug: string,
): Promise<ArticleDetail | null> {
  const [row] = await db
    .select({
      articuloId: articulos.articuloId,
      usuarioId: articulos.usuarioId,
      titulo: articulos.titulo,
      slug: articulos.slug,
      resumen: articulos.resumen,
      minutosLectura: articulos.minutosLectura,
      contenidoJson: articulos.contenidoJson,
      contenidoHtml: articulos.contenidoHtml,
      imagen: articulos.imagen,
      imagenPublicId: articulos.imagenPublicId,
      publicado: articulos.publicado,
      publicadoEn: articulos.publicadoEn,
      creadoEn: articulos.creadoEn,
      actualizadoEn: articulos.actualizadoEn,
      autor: sql<string>`COALESCE(${usuarios.nombre}, ${DEFAULT_AUTHOR_NAME})`,
    })
    .from(articulos)
    .leftJoin(usuarios, eq(usuarios.usuarioId, articulos.usuarioId))
    .where(and(eq(articulos.slug, slug), eq(articulos.publicado, true)))
    .limit(1);

  return row ?? null;
}

export async function getArticleById(
  db: AppDatabase,
  articuloId: number,
): Promise<ArticleDetail | null> {
  const [row] = await db
    .select({
      articuloId: articulos.articuloId,
      usuarioId: articulos.usuarioId,
      titulo: articulos.titulo,
      slug: articulos.slug,
      resumen: articulos.resumen,
      minutosLectura: articulos.minutosLectura,
      contenidoJson: articulos.contenidoJson,
      contenidoHtml: articulos.contenidoHtml,
      imagen: articulos.imagen,
      imagenPublicId: articulos.imagenPublicId,
      publicado: articulos.publicado,
      publicadoEn: articulos.publicadoEn,
      creadoEn: articulos.creadoEn,
      actualizadoEn: articulos.actualizadoEn,
      autor: sql<string>`COALESCE(${usuarios.nombre}, ${DEFAULT_AUTHOR_NAME})`,
    })
    .from(articulos)
    .leftJoin(usuarios, eq(usuarios.usuarioId, articulos.usuarioId))
    .where(eq(articulos.articuloId, articuloId))
    .limit(1);

  return row ?? null;
}

export async function countArticlesByState(db: AppDatabase): Promise<{
  publicados: number;
  borradores: number;
}> {
  const [pub] = await db
    .select({ total: count() })
    .from(articulos)
    .where(eq(articulos.publicado, true));
  const [draft] = await db
    .select({ total: count() })
    .from(articulos)
    .where(eq(articulos.publicado, false));

  return {
    publicados: Number(pub?.total ?? 0),
    borradores: Number(draft?.total ?? 0),
  };
}

export async function listAdminArticles(
  db: AppDatabase,
  options: {
    estado: ArticleStateFilter;
    q?: string;
    orden?: ArticleOrder;
    pagina?: number;
    porPagina?: number;
  },
): Promise<{
  articulos: ArticleSummary[];
  total: number;
  pagina: number;
  paginas: number;
  porPagina: number;
}> {
  const isPublished = options.estado === 'publicados';
  const queryText = (options.q ?? '').trim();
  const porPagina = Math.max(1, Math.min(50, options.porPagina ?? 10));

  const conditions = [eq(articulos.publicado, isPublished)];
  if (queryText) {
    const escaped = queryText.replace(/[%_\\]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const searchCond = or(ilike(articulos.titulo, pattern), ilike(articulos.resumen, pattern));
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = and(...conditions);

  const [countRow] = await db.select({ total: count() }).from(articulos).where(whereClause);
  const total = Number(countRow?.total ?? 0);
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.max(1, Math.min(paginas, options.pagina ?? 1));

  const orderBy =
    options.orden === 'antiguos'
      ? [
          asc(sql`COALESCE(${articulos.publicadoEn}, ${articulos.creadoEn})`),
          asc(articulos.articuloId),
        ]
      : options.orden === 'titulo'
        ? [asc(sql`LOWER(${articulos.titulo})`), asc(articulos.articuloId)]
        : [
            desc(sql`COALESCE(${articulos.publicadoEn}, ${articulos.creadoEn})`),
            desc(articulos.articuloId),
          ];

  const rows = await db
    .select({
      articuloId: articulos.articuloId,
      usuarioId: articulos.usuarioId,
      titulo: articulos.titulo,
      slug: articulos.slug,
      resumen: articulos.resumen,
      minutosLectura: articulos.minutosLectura,
      imagen: articulos.imagen,
      imagenPublicId: articulos.imagenPublicId,
      publicado: articulos.publicado,
      publicadoEn: articulos.publicadoEn,
      creadoEn: articulos.creadoEn,
      actualizadoEn: articulos.actualizadoEn,
      autor: sql<string>`COALESCE(${usuarios.nombre}, ${DEFAULT_AUTHOR_NAME})`,
    })
    .from(articulos)
    .leftJoin(usuarios, eq(usuarios.usuarioId, articulos.usuarioId))
    .where(whereClause)
    .orderBy(...orderBy)
    .limit(porPagina)
    .offset((pagina - 1) * porPagina);

  return { articulos: rows, total, pagina, paginas, porPagina };
}

export async function insertArticleWithUniqueSlug(
  db: AppDatabase,
  data: {
    usuarioId: number;
    titulo: string;
    resumen: string;
    minutosLectura: number;
    contenidoJson: unknown;
    contenidoHtml: string;
    imagen: string | null;
    imagenPublicId: string | null;
    publicado: boolean;
  },
): Promise<{ articuloId: number; slug: string }> {
  const baseSlug = generateSlugBase(data.titulo);
  let slug = baseSlug;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const now = new Date();
      const [inserted] = await db
        .insert(articulos)
        .values({
          usuarioId: data.usuarioId,
          titulo: data.titulo,
          slug,
          resumen: data.resumen,
          minutosLectura: data.minutosLectura,
          contenidoJson: data.contenidoJson,
          contenidoHtml: data.contenidoHtml,
          imagen: data.imagen,
          imagenPublicId: data.imagenPublicId,
          publicado: data.publicado,
          publicadoEn: data.publicado ? now : null,
          actualizadoEn: now,
        })
        .returning({ articuloId: articulos.articuloId, slug: articulos.slug });

      return inserted;
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (code !== '23505' || attempt === 4) {
        throw error;
      }
      slug = `${baseSlug}-${randomSlugSuffix()}`;
    }
  }

  throw new Error('No se pudo generar un identificador único para el artículo.');
}
