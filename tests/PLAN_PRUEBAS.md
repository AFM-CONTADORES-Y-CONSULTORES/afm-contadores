# Plan de Pruebas — AFM Contadores Web (Usuarios y Artículos)

Plan de verificación integral para las secciones de **Usuarios** (`/admin/login`, `/admin`, `/api/auth/*`, `/api/admin/profile`) y **Artículos** (`/#novedades`, `/articulos/[slug]`, `/articulo.php`, `/admin/articulos/*`, `/api/admin/articles/*`) desplegadas en **Cloudflare Pages** (`afmcontadores-web`).

---

## 1. Estrategia y entornos de ejecución

| Entorno | Comando / URL | Qué valida |
| --- | --- | --- |
| **Pruebas unitarias y de seguridad** | `pnpm test` | Hashing PBKDF2, JWT con `jose`, IP `CF-Connecting-IP`, *magic bytes* de imágenes, renderizador seguro de Tiptap JSON, anti-XSS, slugs, extractos y tiempos de lectura |
| **Validación estática y build Edge** | `pnpm typecheck && pnpm check && pnpm build` | TypeScript estricto, diagnósticos Astro y compilación sin dependencias `node:` para Workers V8 |
| **Integración local** | `pnpm dev` (`http://localhost:4321`) | Flujos completos con Neon PostgreSQL y Cloudinary reales |
| **Simulador Edge local** | `pnpm build && pnpm preview` (`http://localhost:8788`) | Comportamiento real en `workerd` (Cloudflare Pages) con `.dev.vars` |
| **Preview en Cloudflare** | `pnpm deploy:preview` (`develop.afmcontadores-web.pages.dev`) | Variables/secretos en Cloudflare, HTTPS real (`Secure` cookies), `CF-Connecting-IP` y caché |

### Precondiciones para pruebas manuales / E2E
1. Archivo `.env` (y `.dev.vars` para `pnpm preview`) configurado con `DATABASE_URL`, `SESSION_SECRET` (>= 32 chars), `CLOUDINARY_*` y `PUBLIC_WEB3FORMS_ACCESS_KEY`.
2. Esquema aplicado con `pnpm db:push`.
3. Al menos un usuario administrador creado con `pnpm admin:seed "Admin Pruebas" "admin@afmcontadores.com" "ClaveSeguraPruebas2026"`.
4. Imágenes de prueba preparadas:
   * Una imagen válida JPG/PNG/WebP/AVIF (< 3.5 MB).
   * Una imagen pesada (> 3.5 MB).
   * Un archivo de texto renombrado a `falsa.jpg` (para probar validación por *magic bytes*).

---

## 2. Sección de Usuarios — Casos de prueba

### 2.1 Alta y mantenimiento por CLI (`scripts/seed-admin.ts`)

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **USR-01** | Crear usuario administrador válido | Ejecutar `pnpm admin:seed "María García" "admin@afmcontadores.com" "ClaveSegura2026!"` | Crea registro en `usuarios` con hash `pbkdf2_sha256$100000$...` y valores iniciales en `sitio_config` | Manual CLI |
| **USR-02** | Validaciones del script seed | Ejecutar con contraseña de 8 caracteres o correo inválido | Termina con código `1` y mensaje descriptivo sin escribir en BD | Manual CLI |
| **USR-03** | Actualizar admin existente (idempotencia) | Re-ejecutar `pnpm admin:seed` con el mismo correo y distinto nombre/contraseña | Actualiza el usuario existente sin duplicar fila ni fallar por `UNIQUE` | Manual CLI |

### 2.2 Autenticación, JWT y protección contra fuerza bruta

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **USR-04** | Hashing PBKDF2-SHA256 y verificación | Ejecutar `hashPassword` y `verifyPassword` | Genera *salts* distintos por llamada; verifica la contraseña correcta y rechaza incorrectas o hashes alterados | Automatizada (`pnpm test`) |
| **USR-05** | Firma y verificación de JWT (`jose`) | Firmar token para `usuarioId`, verificar válido, manipulado y con otro secreto | Extrae el `usuarioId` exacto para token válido y devuelve `null` si está alterado o firmado con otro secreto | Automatizada (`pnpm test`) |
| **USR-06** | Inicio de sesión exitoso | En `/admin/login`, ingresar credenciales válidas y enviar | Responde `200`, establece cookie `afm_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS) y redirige a `/admin` | Manual E2E |
| **USR-07** | Credenciales incorrectas | En `/admin/login`, probar correo inexistente y contraseña incorrecta | Responde `401` con mensaje genérico `"Correo o contraseña incorrectos."` (sin revelar si el correo existe) | Manual E2E |
| **USR-08** | Bloqueo por fuerza bruta (5 intentos / 15 min) | Fallar 5 veces seguidas en `/admin/login` desde la misma IP y hacer un 6.º intento (incluso con contraseña correcta) | Registra intentos usando `CF-Connecting-IP`; el 6.º intento responde `429` (`"Demasiados intentos. Espera 15 minutos."`) | Manual E2E + Unit (`getClientIp`) |
| **USR-09** | Limpieza de intentos tras login exitoso | Fallar 2 veces y luego ingresar correctamente | Elimina los registros de `login_intentos` para esa IP y concede sesión | Manual E2E |
| **USR-10** | Redirección cuando ya hay sesión | Con sesión activa, navegar a `/admin/login` | Redirige automáticamente a `/admin` | Manual E2E |

### 2.3 Control de acceso y cierre de sesión (`src/middleware.ts`)

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **USR-11** | Protección de páginas `/admin/*` | Sin sesión, abrir `/admin`, `/admin/articulos`, `/admin/articulos/crear`, `/admin/articulos/1/editar`, `/admin/articulos/1/vista-previa` | Todas redirigen `302` a `/admin/login` | Manual E2E |
| **USR-12** | Protección de APIs `/api/admin/*` | Sin cookie de sesión, enviar `POST /api/admin/profile`, `POST /api/admin/articles`, `DELETE /api/admin/articles/1`, `POST /api/admin/upload-image` | Todas responden `401` JSON (`No autorizado`) | Manual E2E |
| **USR-13** | Encabezados de seguridad y `noindex` | Inspeccionar cabeceras HTTP de `/admin` y `/admin/login` | Incluyen `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` | Manual E2E |
| **USR-14** | Cierre de sesión | En `/admin`, pulsar **Cerrar sesión** y luego intentar volver atrás o abrir `/admin` | Borra cookie `afm_session`, redirige a `/admin/login` y bloquea acceso posterior a `/admin` y `/api/admin/*` | Manual E2E |

### 2.4 Configuración de perfil, foto Cloudinary y cambio de contraseña (`/admin`)

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **USR-15** | Actualizar nombre y contacto público | Editar nombre, correo y teléfono válidos en `/admin` y guardar; recargar `/` | Muestra aviso de éxito, actualiza hora de última actualización y refleja el nuevo correo, teléfono (`tel:`) y WhatsApp (`wa.me`) en Contacto y Footer | Manual E2E + Unit (`parsePhoneParts`) |
| **USR-16** | Validaciones de perfil | Intentar guardar nombre vacío o > 100 chars, correo inválido o teléfono con < 10 / > 15 dígitos | Responde `422` mostrando errores por campo sin alterar los datos guardados | Manual E2E |
| **USR-17** | Subir, reemplazar y quitar foto de perfil | Subir imagen válida JPG/PNG/WebP/AVIF; subir una segunda imagen; luego pulsar el botón de eliminar fotografía | Sube a Cloudinary (`afmcontadores/perfil`), borra la imagen anterior al reemplazar, y al eliminar borra en Cloudinary y muestra la inicial del nombre | Manual E2E |
| **USR-18** | Validación de archivos de foto | Intentar subir un archivo > 3.5 MB y un `.txt` renombrado a `falsa.jpg` | Ambos son rechazados con `422` por tamaño o *magic bytes* sin llegar a Cloudinary | Automatizada (`pnpm test`) + Manual |
| **USR-19** | Cambio de contraseña y reglas | Probar: actual incorrecta, nueva < 12 chars, igual al correo, igual a la actual, confirmación distinta y finalmente cambio válido | Rechaza los 5 casos inválidos (`422`); en el válido actualiza `password_hash`, renueva cookie JWT y permite iniciar sesión con la nueva contraseña | Manual E2E |

---

## 3. Sección de Artículos — Casos de prueba

### 3.1 Gestión, filtros, búsqueda y paginación (`/admin/articulos`)

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **ART-01** | Pestañas y contadores | Crear 2 publicados y 1 borrador; revisar `/admin/articulos` | Pestaña **Publicados** muestra `2` y **Borradores** muestra `1`; cada pestaña lista solo artículos de ese estado | Manual E2E |
| **ART-02** | Búsqueda por título/resumen | Buscar texto parcial con mayúsculas/minúsculas y caracteres especiales (`%`, `_`) | Filtra coincidencias reales sin errores SQL ni comodines inesperados | Manual E2E |
| **ART-03** | Ordenamiento | Alternar entre `Más recientes`, `Más antiguos` y `Título A–Z` | Ordena correctamente y conserva el filtro al navegar entre páginas | Manual E2E |
| **ART-04** | Paginación (10 por página) y contexto | Con > 10 artículos, ir a página 2, abrir **Editar** o **Vista previa** y pulsar **Volver a gestión** | Conserva `estado`, `q`, `orden` y `pagina` al regresar; si se elimina el único artículo de la última página, retrocede automáticamente a la página válida anterior | Manual E2E |

### 3.2 Creación, edición, borradores y publicación

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **ART-05** | Guardar borrador mínimo | En `/admin/articulos/crear`, escribir solo título (sin resumen, sin imagen destacada, sin texto) y pulsar **Guardar borrador** | Guarda el borrador en Neon (`publicado = false`, `publicado_en = null`) y aparece en la pestaña **Borradores** | Manual E2E |
| **ART-06** | Límites de título y resumen | Intentar enviar título vacío, título > 70 caracteres o resumen > 140 caracteres | Contadores en vivo reflejan longitud y el servidor responde `422` en cualquier exceso | Manual E2E |
| **ART-07** | Requisitos obligatorios para publicar | Intentar **Publicar artículo** sin contenido de texto o sin imagen destacada | Responde `422` con lista de errores enlazados a los campos faltantes; no publica | Manual E2E |
| **ART-08** | Publicación directa y colisión de slugs | Publicar dos artículos con el mismo título exacto (ej. `"Reforma Fiscal 2026"`) | Ambos se crean sin error: el primero recibe `reforma-fiscal-2026` y el segundo `reforma-fiscal-2026-<sufijo>` | Automatizada (`generateSlugBase`) + Manual E2E |
| **ART-09** | Publicar un borrador existente | Editar un borrador, agregar texto e imagen destacada y pulsar **Publicar artículo** | Cambia a `publicado = true`, asigna `publicado_en` en ese momento y conserva el `slug` y autor originales | Manual E2E |
| **ART-10** | Editar un artículo ya publicado | Editar título, resumen y cuerpo de un artículo publicado y pulsar **Guardar cambios** | Actualiza `actualizado_en`, pero **conserva intactos** `slug`, `usuario_id`, `publicado = true` y la fecha original de `publicado_en` | Manual E2E |
| **ART-11** | Reemplazo de imagen destacada | Cambiar la imagen destacada de un artículo y guardar | Sube nueva imagen a Cloudinary (`afmcontadores/articulos`) y elimina el `imagen_public_id` anterior | Manual E2E |
| **ART-12** | Protección de transiciones de estado | Enviar `PUT /api/admin/articles/:id` con `accion: "borrador"` sobre un artículo ya publicado, o `accion: "guardar"` sobre un borrador | Responde `400` (`La acción no corresponde al estado del artículo`) | Manual API |

### 3.3 Editor Tiptap, tablas, imágenes por URL y seguridad anti-XSS

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **ART-13** | Formato enriquecido completo | Usar Negrita, Cursiva, H2, H3, lista con viñetas, lista numerada, cita y enlace `https://` | Se guarda `contenido_json`, se renderiza `contenido_html` en servidor y al reabrir **Editar** se conserva el formato sin pérdida | Automatizada (`pnpm test`) + Manual |
| **ART-14** | Tablas en editor y vista pública | Insertar tabla 3×3, añadir/quitar fila y columna, editar celdas y guardar | Se renderiza con `<thead>`/`<tbody>` en el artículo público y en móvil hace scroll horizontal sin romper el layout | Automatizada (`pnpm test`) + Manual |
| **ART-15** | Imagen interior solo por URL HTTPS + tamaño | Abrir botón **Imagen** en la barra, verificar que no hay carga de archivo local, pegar URL `https://...`, elegir **50%** (o slider **65%**) e insertar; luego hacer clic en la imagen y cambiar a **75%** desde la barra contextual | Muestra vista previa en el diálogo, aplica `width: 50%` / `75%` en editor y en HTML público (`<img ... style="width: 75%;" loading="lazy">`) sin requerir columnas extra en BD | Automatizada (`pnpm test`) + Manual |
| **ART-16** | Rechazo de URLs no HTTPS en imágenes interiores | Intentar insertar `http://...`, `javascript:alert(1)` o `data:image/png;base64,...` | El diálogo y el renderizador de servidor bloquean la inserción (solo se acepta `https://`) | Automatizada (`pnpm test`) + Manual |
| **ART-17** | Anti-XSS y anti-inyección CSS en servidor | Enviar al serializador nodos con `<script>`, enlaces `javascript:`, `onerror`, o `width: "50%; background:url(javascript:alert(1))"` | Escapa todo texto HTML, descarta enlaces/imágenes peligrosas e ignora cualquier `width` fuera del formato estricto `15%–100%` | Automatizada (`pnpm test`) |

### 3.4 Vista previa, eliminación, vista pública y SEO

| ID | Caso de prueba | Pasos | Resultado esperado | Tipo |
| --- | --- | --- | --- | --- |
| **ART-18** | Vista previa de borrador | Abrir `/admin/articulos/:id/vista-previa` con sesión y luego intentar abrir `/articulos/<slug-borrador>` sin sesión | La vista previa muestra banner `"Vista previa de borrador..."` y enlace a editar; la ruta pública devuelve `404` | Manual E2E |
| **ART-19** | Eliminación permanente | En `/admin/articulos`, pulsar eliminar, cancelar primero (no debe borrar), luego confirmar eliminación | Elimina la fila en Neon, borra la imagen destacada en Cloudinary, muestra aviso de confirmación y `/articulos/<slug>` pasa a devolver `404` | Manual E2E |
| **ART-20** | Tarjetas de Novedades y extracto automático | Publicar un artículo con resumen vacío y otro con resumen manual; revisar `/#novedades` | Solo aparecen publicados; el artículo sin resumen muestra un extracto automático <= 140 chars con `…`; la tarjeta muestra la imagen destacada | Automatizada (`pnpm test`) + Manual |
| **ART-21** | Detalle público, SEO y artículos relacionados | Abrir `/articulos/<slug>` e inspeccionar `<head>`, metadatos y barra lateral | Muestra fecha en español (zona `America/Mexico_City`), autor, minutos de lectura, contenido sin duplicar imagen destacada, relacionados sin incluir el artículo actual, etiquetas `og:*`, `canonical` y JSON-LD `Article` | Automatizada (`calculateReadingMinutes`) + Manual |
| **ART-22** | Redirección legacy `301` | Abrir `/articulo.php?slug=<slug-existente>` y `/articulo.php` (sin parámetro) | Redirige con HTTP `301` a `/articulos/<slug-existente>` y `/#novedades` respectivamente | Manual E2E |

---

## 4. Checklist de verificación antes de desplegar a producción (`main`)

- [ ] `pnpm test` pasa al 100 % sin fallos.
- [ ] `pnpm typecheck && pnpm check && pnpm build` terminan con **0 errores y 0 advertencias**.
- [ ] Probado en `pnpm deploy:preview` (`develop.afmcontadores-web.pages.dev`):
  - [ ] Login y logout funcionan con cookie `Secure` + `HttpOnly`.
  - [ ] Foto de perfil e imagen destacada suben y se eliminan en Cloudinary.
  - [ ] Crear borrador → previsualizar → publicar → editar → eliminar funciona de punta a punta en Neon.
  - [ ] Formulario de contacto envía correo por Web3Forms sin tocar DNS/cPanel.
  - [ ] Calculadora ISR 2026 calcula tramos mensual y quincenal correctamente.
- [ ] Confirmar que el comando de despliegue apunta únicamente a `--project-name=afmcontadores-web`.
