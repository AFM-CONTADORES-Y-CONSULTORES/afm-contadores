# AFM Contadores y Consultores — Sitio Web

Sitio web corporativo, blog administrable con editor enriquecido (Tiptap), calculadora de ISR 2026 y formulario de contacto para **AFM Contadores y Consultores**, desplegado en **Cloudflare Pages** (`afmcontadores-web`).

## Stack tecnológico
- **Astro** + TypeScript + `@astrojs/cloudflare` (SSR en Edge V8)
- **React** (islas interactivas: Calculadora ISR 2026, formulario de contacto, panel admin y editor **Tiptap**)
- **Estilos:** Tokens CSS corporativos + **CSS Modules**
- **Base de datos:** **Neon (PostgreSQL)** sobre HTTP con `@neondatabase/serverless` y **Drizzle ORM**
- **Autenticación:** Cookies `HttpOnly`/`Secure`/`SameSite=Lax` firmadas con **`jose`** + hashing `PBKDF2-SHA256` (Web Crypto API)
- **Medios:** **Cloudinary** vía API HTTP firmada
- **Contacto:** **Web3Forms** por HTTP (cero cambios DNS en cPanel)
- **Gestor de paquetes:** `pnpm`
