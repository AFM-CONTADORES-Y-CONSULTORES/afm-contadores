import type { APIRoute } from 'astro';

/**
 * Redirección 301 desde URLs legacy de la versión PHP (/articulo.php?slug=...)
 * hacia la nueva ruta amigable para SEO (/articulos/[slug]).
 */
export const GET: APIRoute = ({ url, redirect }) => {
  const slug = url.searchParams.get('slug')?.trim();
  if (slug) {
    return redirect(`/articulos/${encodeURIComponent(slug)}`, 301);
  }
  return redirect('/#novedades', 301);
};
