import type { APIRoute } from 'astro';
import {
  isCloudinaryConfigured,
  uploadImageToCloudinary,
  validateImageFile,
} from '@/lib/cloudinary';

export const POST: APIRoute = async ({ request, locals }) => {
  const runtimeEnv = locals.runtime?.env;

  if (!isCloudinaryConfigured(runtimeEnv)) {
    return new Response(
      JSON.stringify({
        error:
          'Cloudinary no está configurado. Define CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(JSON.stringify({ error: 'Formato de carga no válido.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const file = formData.get('file');
  const folder = String(formData.get('folder') ?? 'articulos');

  if (!(file instanceof File)) {
    return new Response(JSON.stringify({ error: 'Selecciona una imagen válida.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const validationError = await validateImageFile(file);
  if (validationError) {
    return new Response(JSON.stringify({ error: validationError }), {
      status: 422,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  try {
    const uploaded = await uploadImageToCloudinary(file, folder, runtimeEnv);
    return new Response(JSON.stringify(uploaded), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'No se pudo subir la imagen en este momento.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
