import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Placeholder from '@tiptap/extension-placeholder';
import { ARTICULO_RESUMEN_MAX, ARTICULO_TITULO_MAX } from '@/lib/articles-content';
import styles from './ArticleEditor.module.css';

interface ArticleEditorProps {
  mode: 'create' | 'edit';
  articuloId?: number;
  initialTitulo?: string;
  initialResumen?: string;
  initialImagen?: string | null;
  initialImagenPublicId?: string | null;
  initialContenidoJson?: unknown;
  initialPublicado?: boolean;
  backUrl: string;
}

export default function ArticleEditor({
  mode,
  articuloId,
  initialTitulo = '',
  initialResumen = '',
  initialImagen = null,
  initialImagenPublicId = null,
  initialContenidoJson = null,
  initialPublicado = false,
  backUrl,
}: ArticleEditorProps) {
  const [titulo, setTitulo] = useState(initialTitulo);
  const [resumen, setResumen] = useState(initialResumen);
  const [imagen, setImagen] = useState<string | null>(initialImagen);
  const [imagenPublicId, setImagenPublicId] = useState<string | null>(initialImagenPublicId);

  const [subiendoPortada, setSubiendoPortada] = useState(false);
  const [subiendoInline, setSubiendoInline] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});

  // Dialog refs & state
  const linkDialogRef = useRef<HTMLDialogElement | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');

  const imageUrlDialogRef = useRef<HTMLDialogElement | null>(null);
  const [inlineImageUrl, setInlineImageUrl] = useState('');
  const [inlineImageAlt, setInlineImageAlt] = useState('');
  const [inlineImageError, setInlineImageError] = useState('');

  const tableDialogRef = useRef<HTMLDialogElement | null>(null);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
        },
      }),
      Image.configure({
        allowBase64: false,
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: 'Redacta aquí el contenido del artículo...',
      }),
    ],
    content:
      initialContenidoJson && typeof initialContenidoJson === 'object'
        ? (initialContenidoJson as Record<string, unknown>)
        : '',
    immediatelyRender: false,
  });

  async function uploadToCloudinary(file: File, folder: 'articulos' | 'articulos-contenido') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);

    const response = await fetch('/api/admin/upload-image', {
      method: 'POST',
      body: formData,
    });

    const data = (await response.json()) as {
      url?: string;
      publicId?: string;
      error?: string;
    };

    if (!response.ok || !data.url) {
      throw new Error(data.error ?? 'No se pudo subir la imagen.');
    }

    return { url: data.url, publicId: data.publicId ?? null };
  }

  async function handleFeaturedImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrores((prev) => {
      const next = { ...prev };
      delete next.imagen;
      return next;
    });
    setSubiendoPortada(true);

    try {
      const uploaded = await uploadToCloudinary(file, 'articulos');
      setImagen(uploaded.url);
      setImagenPublicId(uploaded.publicId);
    } catch (err) {
      setErrores((prev) => ({
        ...prev,
        imagen: err instanceof Error ? err.message : 'No se pudo subir la imagen destacada.',
      }));
    } finally {
      setSubiendoPortada(false);
      event.target.value = '';
    }
  }

  async function handleInlineImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !editor) return;

    setSubiendoInline(true);
    try {
      const uploaded = await uploadToCloudinary(file, 'articulos-contenido');
      editor.chain().focus().setImage({ src: uploaded.url, alt: file.name }).run();
    } catch (err) {
      setErrores((prev) => ({
        ...prev,
        general: err instanceof Error ? err.message : 'No se pudo subir la imagen interior.',
      }));
    } finally {
      setSubiendoInline(false);
      event.target.value = '';
    }
  }

  function openLinkDialog() {
    if (!editor) return;
    const currentHref = (editor.getAttributes('link').href as string | undefined) ?? '';
    setLinkUrl(currentHref);
    setLinkError('');
    linkDialogRef.current?.showModal();
  }

  function applyLink(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;

    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      linkDialogRef.current?.close();
      return;
    }

    try {
      const parsed = new URL(trimmed);
      if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) {
        setLinkError('Ingresa un enlace válido que inicie con https://, http:// o mailto:.');
        return;
      }
    } catch {
      setLinkError('Ingresa una URL válida (por ejemplo https://www.sat.gob.mx).');
      return;
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    linkDialogRef.current?.close();
  }

  function openImageUrlDialog() {
    setInlineImageUrl('');
    setInlineImageAlt('');
    setInlineImageError('');
    imageUrlDialogRef.current?.showModal();
  }

  function applyInlineImageUrl(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;

    const trimmed = inlineImageUrl.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setInlineImageError('La imagen debe usar una URL HTTPS.');
        return;
      }
    } catch {
      setInlineImageError('Ingresa una URL HTTPS válida.');
      return;
    }

    editor.chain().focus().setImage({ src: trimmed, alt: inlineImageAlt.trim() }).run();
    imageUrlDialogRef.current?.close();
  }

  function applyInsertTable(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const rows = Math.max(2, Math.min(20, Number(tableRows) || 3));
    const cols = Math.max(1, Math.min(10, Number(tableCols) || 3));
    editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
    tableDialogRef.current?.close();
  }

  async function submitArticle(accion: 'borrador' | 'publicar' | 'guardar') {
    if (!editor || guardando || subiendoPortada || subiendoInline) return;
    setErrores({});
    setGuardando(true);

    try {
      const endpoint =
        mode === 'edit' && articuloId
          ? `/api/admin/articles/${articuloId}`
          : '/api/admin/articles';
      const method = mode === 'edit' ? 'PUT' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          accion,
          titulo,
          resumen,
          imagen,
          imagenPublicId,
          contenidoJson: editor.getJSON(),
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        publicado?: boolean;
        errores?: Record<string, string>;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        if (data.errores) {
          setErrores(data.errores);
        } else {
          setErrores({ general: data.error ?? 'No se pudieron guardar los cambios.' });
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const target = new URL(backUrl, window.location.origin);
      target.searchParams.set('estado', data.publicado ? 'publicados' : 'borradores');
      target.searchParams.set(
        'aviso',
        accion === 'publicar' ? 'publicado' : accion === 'borrador' ? 'borrador' : 'guardado',
      );
      window.location.href = target.toString();
    } catch {
      setErrores({ general: 'Error de conexión al guardar el artículo.' });
    } finally {
      setGuardando(false);
    }
  }

  const inTable = Boolean(editor?.isActive('table'));
  const errorEntries = Object.entries(errores);

  return (
    <section className="art-pagina">
      <a className="art-volver" href={backUrl}>
        <img
          className="art-icono"
          src="/assets/img/articulos/volver.svg"
          alt=""
          width="14"
          height="14"
        />
        Volver a gestión
      </a>

      <h1>{mode === 'edit' ? 'Editar artículo' : 'Crear artículo'}</h1>

      <form
        className="art-formulario"
        onSubmit={(e) => e.preventDefault()}
        noValidate
      >
        {errorEntries.length > 0 && (
          <div className="art-errores" role="alert">
            <p>No se guardaron los cambios. Revisa lo siguiente:</p>
            <ul>
              {errorEntries.map(([campo, msg]) => (
                <li key={campo}>
                  {campo !== 'general' ? <a href={`#${campo}`}>{msg}</a> : msg}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="art-campo">
          <label className="art-etiqueta-titulo" htmlFor="titulo">
            Título del artículo <span aria-hidden="true">*</span>
          </label>
          <input
            id="titulo"
            name="titulo"
            maxLength={ARTICULO_TITULO_MAX}
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            aria-describedby="titulo-ayuda titulo-error"
            aria-invalid={Boolean(errores.titulo)}
          />
          <span id="titulo-ayuda" className="art-ayuda">
            {titulo.length} / {ARTICULO_TITULO_MAX} caracteres
          </span>
          <span id="titulo-error" className="art-error">
            {errores.titulo ?? ''}
          </span>
        </div>

        <div className="art-campo">
          <label htmlFor="resumen">Resumen (opcional)</label>
          <textarea
            id="resumen"
            name="resumen"
            rows={3}
            maxLength={ARTICULO_RESUMEN_MAX}
            value={resumen}
            onChange={(e) => setResumen(e.target.value)}
            aria-describedby="resumen-ayuda resumen-error"
            aria-invalid={Boolean(errores.resumen)}
          />
          <span id="resumen-ayuda" className="art-ayuda">
            {resumen.length} / {ARTICULO_RESUMEN_MAX} caracteres
          </span>
          <span id="resumen-error" className="art-error">
            {errores.resumen ?? ''}
          </span>
        </div>

        <div className="art-campo">
          <label htmlFor="imagen">
            Imagen destacada <span className="art-ayuda">(obligatoria al publicar)</span>
          </label>
          <div className="art-imagen-campo">
            {imagen && (
              <img src={imagen} alt="Vista previa de la imagen destacada" />
            )}
            <div>
              <p className="art-ayuda">
                JPG, PNG, WebP o AVIF. Máximo 3.5 MB. Recomendado: 1200 × 630 px (se sube a Cloudinary).
              </p>
              <label className="art-boton art-boton-suave art-subir" htmlFor="imagen">
                <img
                  className="art-icono"
                  src="/assets/img/articulos/subir.svg"
                  alt=""
                  width="14"
                  height="14"
                />
                {subiendoPortada ? 'Subiendo...' : 'Subir imagen'}
              </label>
              <input
                className="art-solo-lector"
                type="file"
                id="imagen"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={handleFeaturedImageUpload}
                disabled={subiendoPortada}
                aria-describedby="imagen-error"
                aria-invalid={Boolean(errores.imagen)}
              />
              {imagen && (
                <button
                  className="art-quitar-imagen"
                  type="button"
                  onClick={() => {
                    setImagen(null);
                    setImagenPublicId(null);
                  }}
                >
                  Eliminar
                </button>
              )}
            </div>
          </div>
          <span id="imagen-error" className="art-error">
            {errores.imagen ?? ''}
          </span>
        </div>

        <div className="art-campo art-editor" id="contenido">
          <label>
            Contenido del artículo <span aria-hidden="true">*</span>
          </label>

          <div className={styles.toolbar} role="toolbar" aria-label="Formato del contenido">
            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('bold') ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              aria-label="Negrita"
              title="Negrita"
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('italic') ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              aria-label="Cursiva"
              title="Cursiva"
            >
              <em>I</em>
            </button>

            <span className={styles.toolbarDivider} aria-hidden="true" />

            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('heading', { level: 2 }) ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              aria-label="Encabezado nivel 2"
              title="Subtítulo H2"
            >
              H2
            </button>
            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('heading', { level: 3 }) ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
              aria-label="Encabezado nivel 3"
              title="Subtítulo H3"
            >
              H3
            </button>

            <span className={styles.toolbarDivider} aria-hidden="true" />

            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('bulletList') ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              aria-label="Lista con viñetas"
              title="Lista con viñetas"
            >
              • Lista
            </button>
            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('orderedList') ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              aria-label="Lista numerada"
              title="Lista numerada"
            >
              1. Lista
            </button>
            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('blockquote') ? styles.toolbarBtnActive : ''}`}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              aria-label="Cita"
              title="Cita"
            >
              “Cita”
            </button>

            <span className={styles.toolbarDivider} aria-hidden="true" />

            <button
              type="button"
              className={`${styles.toolbarBtn} ${editor?.isActive('link') ? styles.toolbarBtnActive : ''}`}
              onClick={openLinkDialog}
              aria-label="Enlace"
              title="Insertar o editar enlace"
            >
              Enlace
            </button>
            <button
              type="button"
              className={styles.toolbarBtn}
              onClick={() => inlineFileInputRef.current?.click()}
              disabled={subiendoInline}
              aria-label="Subir imagen al artículo"
              title="Subir imagen a Cloudinary"
            >
              + Imagen
            </button>
            <button
              type="button"
              className={styles.toolbarBtn}
              onClick={openImageUrlDialog}
              aria-label="Insertar imagen por URL"
              title="Insertar imagen mediante URL HTTPS"
            >
              URL Img
            </button>
            <button
              type="button"
              className={`${styles.toolbarBtn} ${inTable ? styles.toolbarBtnActive : ''}`}
              onClick={() => tableDialogRef.current?.showModal()}
              aria-label="Insertar tabla"
              title="Insertar tabla"
            >
              Tabla
            </button>

            <input
              ref={inlineFileInputRef}
              className="art-solo-lector"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleInlineImageUpload}
            />

            {subiendoInline && (
              <span className={styles.uploadStatus}>Subiendo imagen...</span>
            )}
          </div>

          {inTable && editor && (
            <div className="art-tabla-controles" aria-label="Acciones de tabla">
              <span>Tabla:</span>
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowBefore().run()}
              >
                + Fila arriba
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                + Fila abajo
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnBefore().run()}
              >
                + Col. izq.
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
              >
                + Col. der.
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteRow().run()}
              >
                Quitar fila
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteColumn().run()}
              >
                Quitar col.
              </button>
              <button
                type="button"
                className="art-tabla-eliminar"
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                Eliminar tabla
              </button>
            </div>
          )}

          <div className={styles.editorContainer}>
            <EditorContent editor={editor} />
          </div>

          <span id="contenido-error" className="art-error">
            {errores.contenido ?? ''}
          </span>
        </div>

        <div className="art-formulario-acciones">
          <a className="art-descartar" href={backUrl}>
            <img
              className="art-icono"
              src="/assets/img/articulos/descartar.svg"
              alt=""
              width="14"
              height="14"
            />
            Descartar{mode === 'create' ? ' borrador' : ''}
          </a>

          <div>
            {!initialPublicado ? (
              <>
                <button
                  className="art-boton art-boton-borrador"
                  type="button"
                  disabled={guardando || subiendoPortada}
                  onClick={() => submitArticle('borrador')}
                >
                  <img
                    className="art-icono"
                    src="/assets/img/articulos/borrador.svg"
                    alt=""
                    width="14"
                    height="14"
                  />
                  {guardando ? 'Guardando...' : 'Guardar borrador'}
                </button>
                <button
                  className="art-boton"
                  type="button"
                  disabled={guardando || subiendoPortada}
                  onClick={() => submitArticle('publicar')}
                >
                  <img
                    className="art-icono"
                    src="/assets/img/articulos/publicar.svg"
                    alt=""
                    width="14"
                    height="14"
                  />
                  {guardando ? 'Publicando...' : 'Publicar artículo'}
                </button>
              </>
            ) : (
              <button
                className="art-boton"
                type="button"
                disabled={guardando || subiendoPortada}
                onClick={() => submitArticle('guardar')}
              >
                {guardando ? 'Guardando...' : 'Guardar cambios'}
              </button>
            )}
          </div>
        </div>
      </form>

      <dialog ref={linkDialogRef} className="art-dialogo" aria-labelledby="dialogo-enlace-titulo">
        <form onSubmit={applyLink}>
          <h2 id="dialogo-enlace-titulo">Insertar enlace</h2>
          <label htmlFor="enlace-url">URL (déjalo vacío para quitar el enlace)</label>
          <input
            id="enlace-url"
            type="url"
            placeholder="https://www.sat.gob.mx"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          <p className="art-error" role="alert">
            {linkError}
          </p>
          <div className="art-dialogo-acciones">
            <button
              className="art-boton art-boton-suave"
              type="button"
              onClick={() => linkDialogRef.current?.close()}
            >
              Cancelar
            </button>
            <button className="art-boton" type="submit">
              Aplicar
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={imageUrlDialogRef}
        className="art-dialogo"
        aria-labelledby="imagen-interior-titulo"
      >
        <form onSubmit={applyInlineImageUrl}>
          <h2 id="imagen-interior-titulo">Insertar imagen por URL</h2>
          <label htmlFor="imagen-url">URL HTTPS de la imagen</label>
          <input
            id="imagen-url"
            type="url"
            required
            placeholder="https://res.cloudinary.com/..."
            value={inlineImageUrl}
            onChange={(e) => setInlineImageUrl(e.target.value)}
          />
          <label htmlFor="imagen-alt" style={{ display: 'block', marginTop: 12 }}>
            Texto alternativo (opcional)
          </label>
          <input
            id="imagen-alt"
            type="text"
            placeholder="Descripción breve de la imagen"
            value={inlineImageAlt}
            onChange={(e) => setInlineImageAlt(e.target.value)}
          />
          <p className="art-error" role="alert">
            {inlineImageError}
          </p>
          <div className="art-dialogo-acciones">
            <button
              className="art-boton art-boton-suave"
              type="button"
              onClick={() => imageUrlDialogRef.current?.close()}
            >
              Cancelar
            </button>
            <button className="art-boton" type="submit">
              Insertar
            </button>
          </div>
        </form>
      </dialog>

      <dialog ref={tableDialogRef} className="art-dialogo" aria-labelledby="dialogo-tabla-titulo">
        <form onSubmit={applyInsertTable}>
          <h2 id="dialogo-tabla-titulo">Insertar tabla</h2>
          <p className="art-ayuda">La primera fila se mostrará como encabezado de la tabla.</p>
          <div className="art-dialogo-grid">
            <div>
              <label htmlFor="tabla-filas">Filas (2–20)</label>
              <input
                id="tabla-filas"
                type="number"
                min={2}
                max={20}
                value={tableRows}
                onChange={(e) => setTableRows(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label htmlFor="tabla-columnas">Columnas (1–10)</label>
              <input
                id="tabla-columnas"
                type="number"
                min={1}
                max={10}
                value={tableCols}
                onChange={(e) => setTableCols(Number(e.target.value))}
                required
              />
            </div>
          </div>
          <div className="art-dialogo-acciones">
            <button
              className="art-boton art-boton-suave"
              type="button"
              onClick={() => tableDialogRef.current?.close()}
            >
              Cancelar
            </button>
            <button className="art-boton" type="submit">
              Insertar tabla
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
