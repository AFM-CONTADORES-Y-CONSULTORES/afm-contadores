# AFM Contadores y Consultores — Sitio Web (Cloudflare Pages)

Sitio web corporativo, calculadora de ISR 2026, blog administrable con editor enriquecido (**Tiptap** + **Cloudinary**) y formulario de contacto (**Web3Forms**) para **AFM Contadores y Consultores**.

Diseñado 100 % para el runtime *Edge V8* de **Cloudflare Pages** (`afmcontadores-web`) bajo **`https://www.afmcontadores.com`**.

---

## Restricciones críticas de infraestructura (NO TOCAR)

* **Dominio y DNS:** Los nameservers permanecen en Megacable/cPanel (`ns1.ho1a.cloud` y `ns2.ho1a.cloud`). **No migrar Nameservers ni modificar registros DNS existentes.**
* **Correos corporativos:** Los buzones `@afmcontadores.com` operan en cPanel (`34.196.32.30`) mediante `mail.`, `MX` y `TXT` (SPF/DKIM/DMARC). Permanecen 100 % intocados (por ello el formulario de contacto usa **Web3Forms** por HTTP sin cambios DNS).
* **Alcance del dominio:** El sitio opera exclusivamente bajo `https://www.afmcontadores.com`.
* **Proyecto objetivo en Cloudflare Pages:** únicamente **`afmcontadores-web`** (modo *Direct Upload*, producción en `main` y vista previa en `develop`). **Nunca abrir, editar ni desplegar sobre otros proyectos de la cuenta (`erpafmcontadores`, `erpafmcc`, `erp-lamasfresa`).**

---

## Stack tecnológico

* **Framework:** Astro 5 + TypeScript estricto + `@astrojs/cloudflare` (SSR en Edge V8)
* **Islas interactivas:** React 19 (Calculadora ISR 2026 en cliente, formulario Web3Forms, panel administrativo y editor **Tiptap**)
* **Estilos:** Tokens CSS corporativos + CSS Modules (sin Bootstrap) y tipografías locales en `public/assets/fonts/`
* **Base de datos:** **Neon (PostgreSQL)** sobre HTTP con `@neondatabase/serverless` y **Drizzle ORM** (sin `pg` ni Prisma)
* **Autenticación admin:** Cookies `HttpOnly` / `Secure` / `SameSite=Lax` firmadas con **`jose`** (HS256) + contraseñas con **Web Crypto API (`PBKDF2-SHA256`, 100 000 iteraciones)** + protección contra fuerza bruta leyendo `CF-Connecting-IP`
* **Imágenes:** **Cloudinary** vía API HTTP firmada con Web Crypto SHA-1 (portadas, imágenes interiores de artículos y foto de perfil)
* **Contacto:** **Web3Forms** vía HTTP con *honeypot*, `replyto` y soporte opcional para *hCaptcha*

---

## Desarrollo local

Requisitos: **Node.js 22 LTS** y **pnpm**.

```bash
# 1. Instalar dependencias
pnpm install

# 2. Configurar variables locales
cp .env.example .env
# (Opcional para probar con `pnpm preview` en Wrangler)
cp .env .dev.vars

# 3. Aplicar esquema en Neon PostgreSQL
pnpm db:push

# 4. Crear o actualizar el primer administrador
pnpm admin:seed "Nombre del Administrador" "admin@afmcontadores.com" "tu-contraseña-de-12-caracteres"

# 5. Iniciar servidor de desarrollo
pnpm dev
```

Rutas principales:
* Sitio público: `/`
* Detalle de artículo: `/articulos/<slug>` (con redirección `301` desde `/articulo.php?slug=<slug>`)
* Inicio de sesión admin: `/admin/login`
* Configuración del despacho y perfil: `/admin`
* Gestión y editor de artículos: `/admin/articulos`

---

## Variables de entorno en Cloudflare Pages

Configúralas en **Cloudflare Dashboard → Pages → `afmcontadores-web` → Settings → Variables and Secrets** tanto en **Preview** como en **Production**:

| Variable | Tipo | Descripción |
| --- | --- | --- |
| `DATABASE_URL` | Secret | Cadena de conexión PostgreSQL de Neon (`?sslmode=require`) |
| `SESSION_SECRET` | Secret | Cadena aleatoria de al menos 32 caracteres para firmar cookies JWT |
| `CLOUDINARY_CLOUD_NAME` | Variable | Nombre del cloud de Cloudinary |
| `CLOUDINARY_API_KEY` | Variable | API Key de Cloudinary |
| `CLOUDINARY_API_SECRET` | Secret | API Secret de Cloudinary (para firma SHA-1 en servidor) |
| `CLOUDINARY_FOLDER` | Variable | Carpeta base en Cloudinary (por defecto `afmcontadores`) |
| `PUBLIC_WEB3FORMS_ACCESS_KEY` | Variable | Llave pública de Web3Forms apuntando a `contacto@afmcontadores.com` |
| `PUBLIC_HCAPTCHA_SITEKEY` | Variable *(opcional)* | Sitekey público de hCaptcha si lo habilitas en Web3Forms |

> No es necesario habilitar `nodejs_compat`: el bundle compilado en `dist/_worker.js` usa únicamente APIs estándar Web/Edge.

---

## Flujo de despliegue (Direct Upload con Wrangler)

### Vista previa (sin afectar `www.afmcontadores.com`)
```bash
pnpm build
pnpm dlx wrangler pages deploy dist --project-name=afmcontadores-web --branch=develop
```
*(o usando el script `pnpm deploy:preview`)*

### Producción (`www.afmcontadores.com`)
```bash
pnpm build
pnpm dlx wrangler pages deploy dist --project-name=afmcontadores-web --branch=main
```
*(o usando el script `pnpm deploy:prod`)*

### Automatización con GitHub Actions
El flujo [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) despliega automáticamente:
* Push a `develop` → **Preview** en `afmcontadores-web`
* Push a `main` → **Production** en `afmcontadores-web`

Configura en tu repositorio privado de GitHub (**Settings → Secrets and variables → Actions**):
* **Secrets:** `CLOUDFLARE_API_TOKEN` (permiso *Cloudflare Pages: Edit*) y `CLOUDFLARE_ACCOUNT_ID`
* **Variables:** `PUBLIC_WEB3FORMS_ACCESS_KEY` (y opcionalmente `PUBLIC_HCAPTCHA_SITEKEY`)

---

## Scripts útiles

```bash
pnpm check        # Diagnóstico de tipos Astro + TypeScript
pnpm typecheck    # Validación estricta con tsc --noEmit
pnpm build        # Compilación SSR para Cloudflare Pages (dist/)
pnpm db:generate  # Generar migraciones SQL desde src/db/schema.ts
pnpm db:push      # Aplicar esquema directamente a Neon
pnpm db:studio    # Explorador visual de Drizzle Studio
```
