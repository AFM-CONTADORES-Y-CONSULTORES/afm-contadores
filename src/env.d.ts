/// <reference types="astro/client" />

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

interface Env {
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  CLOUDINARY_FOLDER?: string;
  PUBLIC_WEB3FORMS_ACCESS_KEY?: string;
  PUBLIC_HCAPTCHA_SITEKEY?: string;
}

declare namespace App {
  interface Locals extends Runtime {
    user: {
      usuarioId: number;
      nombre: string;
      correo: string;
      foto: string | null;
    } | null;
  }
}
