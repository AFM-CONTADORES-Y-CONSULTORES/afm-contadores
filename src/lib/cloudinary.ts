import { getEnvVar, requireEnvVar, type RuntimeEnv } from '@/lib/env';

export const MAX_IMAGE_BYTES = 3_670_016; // 3.5 MB
export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const ALLOWED_SUBFOLDERS = new Set(['articulos', 'articulos-contenido', 'perfil']);

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
}

type DetectedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';

function bytesToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function bytesToAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  const limit = Math.min(bytes.length, end);
  for (let i = start; i < limit; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function detectImageMime(bytes: Uint8Array): DetectedImageMime | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF: ISO BMFF box with "ftyp" at offset 4 and avif/avis brand
  if (bytesToAscii(bytes, 4, 8) === 'ftyp') {
    const headerBrands = bytesToAscii(bytes, 8, Math.min(bytes.length, 32));
    if (headerBrands.includes('avif') || headerBrands.includes('avis')) {
      return 'image/avif';
    }
  }

  return null;
}

async function signCloudinaryParams(
  params: Record<string, string>,
  apiSecret: string,
): Promise<string> {
  const sorted = Object.keys(params)
    .filter((key) => params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  const data = new TextEncoder().encode(`${sorted}${apiSecret}`);
  const digest = await crypto.subtle.digest('SHA-1', data);
  return bytesToHex(digest);
}

export function isCloudinaryConfigured(runtimeEnv?: RuntimeEnv): boolean {
  return Boolean(
    getEnvVar(runtimeEnv, 'CLOUDINARY_CLOUD_NAME') &&
      getEnvVar(runtimeEnv, 'CLOUDINARY_API_KEY') &&
      getEnvVar(runtimeEnv, 'CLOUDINARY_API_SECRET'),
  );
}

export async function validateImageFile(file: File): Promise<string | null> {
  if (file.size <= 0) {
    return 'El archivo de imagen está vacío.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'La imagen no debe superar 3.5 MB.';
  }

  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const detected = detectImageMime(head);
  if (!detected) {
    return 'El archivo no corresponde a una imagen JPG, PNG, WebP o AVIF válida.';
  }

  return null;
}

export async function uploadImageToCloudinary(
  file: File,
  subfolder: string,
  runtimeEnv?: RuntimeEnv,
): Promise<CloudinaryUploadResult> {
  if (file.size <= 0) {
    throw new Error('El archivo de imagen está vacío.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('La imagen no debe superar 3.5 MB.');
  }

  const rawBuffer = await file.arrayBuffer();
  const detectedMime = detectImageMime(new Uint8Array(rawBuffer.slice(0, 32)));
  if (!detectedMime) {
    throw new Error('El archivo no corresponde a una imagen JPG, PNG, WebP o AVIF válida.');
  }

  const cloudName = requireEnvVar(runtimeEnv, 'CLOUDINARY_CLOUD_NAME');
  const apiKey = requireEnvVar(runtimeEnv, 'CLOUDINARY_API_KEY');
  const apiSecret = requireEnvVar(runtimeEnv, 'CLOUDINARY_API_SECRET');
  const baseFolder = getEnvVar(runtimeEnv, 'CLOUDINARY_FOLDER') || 'afmcontadores';
  const safeSubfolder = ALLOWED_SUBFOLDERS.has(subfolder) ? subfolder : 'articulos';
  const folder = `${baseFolder}/${safeSubfolder}`;
  const timestamp = String(Math.floor(Date.now() / 1000));

  const signature = await signCloudinaryParams({ folder, timestamp }, apiSecret);

  const normalizedBlob = new Blob([rawBuffer], { type: detectedMime });
  const extByMime: Record<DetectedImageMime, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
  };
  const uploadFilename = `upload.${extByMime[detectedMime]}`;

  const formData = new FormData();
  formData.append('file', normalizedBlob, uploadFilename);
  formData.append('api_key', apiKey);
  formData.append('timestamp', timestamp);
  formData.append('folder', folder);
  formData.append('signature', signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: 'POST',
      body: formData,
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('Cloudinary upload error:', response.status, detail);
    throw new Error('No se pudo subir la imagen a Cloudinary. Inténtalo nuevamente.');
  }

  const payload = (await response.json()) as {
    secure_url?: string;
    public_id?: string;
    width?: number;
    height?: number;
  };

  if (!payload.secure_url || !payload.public_id) {
    throw new Error('Respuesta inesperada de Cloudinary al subir la imagen.');
  }

  return {
    url: payload.secure_url,
    publicId: payload.public_id,
    width: payload.width ?? 0,
    height: payload.height ?? 0,
  };
}

export async function deleteImageFromCloudinary(
  publicId: string | null | undefined,
  runtimeEnv?: RuntimeEnv,
): Promise<void> {
  if (!publicId || !isCloudinaryConfigured(runtimeEnv)) return;

  try {
    const cloudName = requireEnvVar(runtimeEnv, 'CLOUDINARY_CLOUD_NAME');
    const apiKey = requireEnvVar(runtimeEnv, 'CLOUDINARY_API_KEY');
    const apiSecret = requireEnvVar(runtimeEnv, 'CLOUDINARY_API_SECRET');
    const timestamp = String(Math.floor(Date.now() / 1000));

    const signature = await signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);

    const body = new URLSearchParams({
      public_id: publicId,
      api_key: apiKey,
      timestamp,
      signature,
    });

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      },
    );

    if (!response.ok) {
      console.error('Cloudinary destroy failed:', response.status, await response.text());
    }
  } catch (error) {
    console.error('Error al eliminar imagen en Cloudinary:', error);
  }
}
