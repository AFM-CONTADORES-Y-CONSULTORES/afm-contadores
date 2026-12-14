import { useRef, useState } from 'react';

interface ArticleDeleteButtonProps {
  articuloId: number;
  titulo: string;
}

export default function ArticleDeleteButton({ articuloId, titulo }: ArticleDeleteButtonProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  function openDialog() {
    setError('');
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (deleting) return;
    dialogRef.current?.close();
  }

  async function confirmDelete() {
    setDeleting(true);
    setError('');

    try {
      const response = await fetch(`/api/admin/articles/${articuloId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(data.error ?? 'No se pudo eliminar el artículo.');
        setDeleting(false);
        return;
      }

      const url = new URL(window.location.href);
      url.searchParams.set('aviso', 'eliminado');
      window.location.href = url.toString();
    } catch {
      setError('No se pudo conectar con el servidor.');
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        className="art-accion"
        type="button"
        onClick={openDialog}
        aria-label={`Eliminar ${titulo}`}
        title={`Eliminar ${titulo}`}
      >
        <img
          className="art-icono"
          src="/assets/img/articulos/eliminar.svg"
          alt=""
          width="16"
          height="16"
        />
      </button>

      <dialog
        ref={dialogRef}
        className="art-dialogo"
        aria-labelledby={`eliminar-titulo-${articuloId}`}
        aria-describedby={`eliminar-desc-${articuloId}`}
      >
        <h2 id={`eliminar-titulo-${articuloId}`}>Eliminar artículo</h2>
        <p id={`eliminar-desc-${articuloId}`}>
          ¿Quieres eliminar «<strong>{titulo}</strong>»? Esta acción es permanente.
        </p>
        {error && (
          <p className="art-error" role="alert">
            {error}
          </p>
        )}
        <div className="art-dialogo-acciones">
          <button
            className="art-boton art-boton-suave"
            type="button"
            onClick={closeDialog}
            disabled={deleting}
          >
            Cancelar
          </button>
          <button
            className="art-boton art-boton-peligro"
            type="button"
            onClick={confirmDelete}
            disabled={deleting}
          >
            {deleting ? 'Eliminando...' : 'Eliminar'}
          </button>
        </div>
      </dialog>
    </>
  );
}
