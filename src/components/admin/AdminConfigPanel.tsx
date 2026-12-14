import { useState, type ChangeEvent, type SyntheticEvent } from 'react';
import { formatFechaActualizacion } from '@/lib/dates';

interface AdminConfigPanelProps {
  initialNombre: string;
  initialFoto: string | null;
  initialCorreoContacto: string;
  initialTelefonoContacto: string;
  initialActualizadoEn: string | null;
}

const ADMIN_NOMBRE_MAX = 100;
const ADMIN_CORREO_MAX = 150;
const ADMIN_TELEFONO_MAX = 25;
const ADMIN_PASSWORD_MIN = 12;
const ADMIN_PASSWORD_MAX = 128;

export default function AdminConfigPanel({
  initialNombre,
  initialFoto,
  initialCorreoContacto,
  initialTelefonoContacto,
  initialActualizadoEn,
}: AdminConfigPanelProps) {
  const [nombrePerfil, setNombrePerfil] = useState(initialNombre);
  const [foto, setFoto] = useState<string | null>(initialFoto);
  const [nombre, setNombre] = useState(initialNombre);
  const [correoContacto, setCorreoContacto] = useState(initialCorreoContacto);
  const [telefonoContacto, setTelefonoContacto] = useState(initialTelefonoContacto);
  const [actualizadoEn, setActualizadoEn] = useState<string | null>(initialActualizadoEn);

  const [passwordActual, setPasswordActual] = useState('');
  const [passwordNueva, setPasswordNueva] = useState('');
  const [passwordConfirmar, setPasswordConfirmar] = useState('');

  const [mensaje, setMensaje] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const [errorFoto, setErrorFoto] = useState('');
  const [erroresPerfil, setErroresPerfil] = useState<Record<string, string>>({});
  const [erroresPassword, setErroresPassword] = useState<Record<string, string>>({});

  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [guardandoPass, setGuardandoPass] = useState(false);

  const inicial = (nombrePerfil.trim().charAt(0) || 'A').toUpperCase();
  const ultimaActualizacion = formatFechaActualizacion(actualizadoEn);

  async function handleFotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setMensaje('');
    setErrorGeneral('');
    setErrorFoto('');
    setSubiendoFoto(true);

    try {
      const formData = new FormData();
      formData.append('foto', file);

      const response = await fetch('/api/admin/profile', {
        method: 'POST',
        body: formData,
      });

      const data = (await response.json()) as {
        ok?: boolean;
        foto?: string;
        mensaje?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setErrorFoto(data.error ?? 'No se pudo actualizar la fotografía.');
        return;
      }

      const nextFoto = data.foto ?? null;
      setFoto(nextFoto);
      window.dispatchEvent(
        new CustomEvent('afm:profile-updated', {
          detail: { foto: nextFoto, nombre: nombrePerfil },
        }),
      );
      setMensaje(data.mensaje ?? 'Tu fotografía de perfil se actualizó correctamente.');
    } catch {
      setErrorFoto('No se pudo subir la fotografía en este momento.');
    } finally {
      setSubiendoFoto(false);
      event.target.value = '';
    }
  }

  async function handleQuitarFoto() {
    if (!foto || subiendoFoto) return;
    if (!window.confirm('¿Deseas eliminar tu fotografía de perfil?')) return;

    setMensaje('');
    setErrorGeneral('');
    setErrorFoto('');
    setSubiendoFoto(true);

    try {
      const response = await fetch('/api/admin/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'quitar_foto' }),
      });

      const data = (await response.json()) as { ok?: boolean; mensaje?: string; error?: string };
      if (!response.ok || !data.ok) {
        setErrorGeneral(data.error ?? 'No se pudo eliminar la fotografía.');
        return;
      }

      setFoto(null);
      window.dispatchEvent(
        new CustomEvent('afm:profile-updated', {
          detail: { foto: null, nombre: nombrePerfil },
        }),
      );
      setMensaje(data.mensaje ?? 'Se eliminó tu fotografía de perfil.');
    } catch {
      setErrorGeneral('No se pudo eliminar la fotografía.');
    } finally {
      setSubiendoFoto(false);
    }
  }

  async function handleGuardarPerfil(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje('');
    setErrorGeneral('');
    setErroresPerfil({});
    setGuardandoPerfil(true);

    try {
      const response = await fetch('/api/admin/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accion: 'perfil',
          nombre,
          correo_contacto: correoContacto,
          telefono_contacto: telefonoContacto,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        mensaje?: string;
        error?: string;
        errores?: Record<string, string>;
        datos?: { nombre: string; correo_contacto: string; telefono_contacto: string };
        actualizadoEn?: string;
      };

      if (!response.ok || !data.ok) {
        if (data.errores) setErroresPerfil(data.errores);
        if (data.error) setErrorGeneral(data.error);
        return;
      }

      if (data.datos) {
        setNombrePerfil(data.datos.nombre);
        setNombre(data.datos.nombre);
        setCorreoContacto(data.datos.correo_contacto);
        setTelefonoContacto(data.datos.telefono_contacto);
        window.dispatchEvent(
          new CustomEvent('afm:profile-updated', {
            detail: { foto, nombre: data.datos.nombre },
          }),
        );
      }
      if (data.actualizadoEn) setActualizadoEn(data.actualizadoEn);
      setMensaje(data.mensaje ?? 'La configuración se guardó correctamente.');
    } catch {
      setErrorGeneral('No se pudo guardar la configuración.');
    } finally {
      setGuardandoPerfil(false);
    }
  }

  function handleDescartarPerfil() {
    setNombre(nombrePerfil);
    setCorreoContacto(initialCorreoContacto);
    setTelefonoContacto(initialTelefonoContacto);
    setErroresPerfil({});
    setMensaje('');
    setErrorGeneral('');
  }

  async function handleCambiarPassword(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje('');
    setErrorGeneral('');
    setErroresPassword({});
    setGuardandoPass(true);

    try {
      const response = await fetch('/api/admin/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accion: 'password',
          password_actual: passwordActual,
          password_nueva: passwordNueva,
          password_confirmar: passwordConfirmar,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        mensaje?: string;
        error?: string;
        errores?: Record<string, string>;
      };

      if (!response.ok || !data.ok) {
        if (data.errores) setErroresPassword(data.errores);
        if (data.error) setErrorGeneral(data.error);
        return;
      }

      setPasswordActual('');
      setPasswordNueva('');
      setPasswordConfirmar('');
      setMensaje(data.mensaje ?? 'Tu contraseña se actualizó correctamente.');
    } catch {
      setErrorGeneral('No se pudo actualizar la contraseña.');
    } finally {
      setGuardandoPass(false);
    }
  }

  return (
    <section className="cfg-pagina">
      <a className="cfg-volver" href="/">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5"></path>
          <path d="M12 19l-7-7 7-7"></path>
        </svg>
        <span>Página principal</span>
      </a>

      <h1 className="cfg-titulo">Configuración</h1>

      {mensaje && (
        <p className="cfg-aviso" role="status">
          {mensaje}
        </p>
      )}

      {errorGeneral && (
        <p className="cfg-alerta-error" role="alert">
          {errorGeneral}
        </p>
      )}

      <div className="cfg-grid">
        <aside className="cfg-card cfg-card-perfil" aria-label="Perfil del administrador">
          <div className="cfg-avatar" aria-hidden="true">
            {foto ? (
              <img className="cfg-avatar-img" src={foto} alt={`Fotografía de ${nombrePerfil}`} />
            ) : (
              <span>{inicial}</span>
            )}
          </div>

          <p className="cfg-nombre-perfil">{nombrePerfil}</p>

          <div className="cfg-foto-acciones">
            <div className="cfg-foto-form">
              <label className="cfg-btn-foto" htmlFor="foto-perfil">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
                <span>{subiendoFoto ? 'Subiendo...' : 'Cambiar Fotografía'}</span>
              </label>
              <input
                className="cfg-solo-lector"
                type="file"
                id="foto-perfil"
                name="foto"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={handleFotoChange}
                disabled={subiendoFoto}
              />
            </div>

            <button
              className="cfg-btn-borrar-foto"
              type="button"
              aria-label="Eliminar fotografía"
              title="Eliminar fotografía"
              onClick={handleQuitarFoto}
              disabled={!foto || subiendoFoto}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6"></path>
                <path d="M14 11v6"></path>
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
              </svg>
            </button>
          </div>

          {errorFoto ? (
            <p className="cfg-error" role="alert">
              {errorFoto}
            </p>
          ) : !foto ? (
            <p className="cfg-foto-ayuda">JPG, PNG, WebP o AVIF (máx. 3.5 MB).</p>
          ) : null}

          <div className="cfg-perfil-enlaces">
            <a className="cfg-enlace-panel" href="/admin/articulos">
              Gestión de artículos
            </a>
            <form className="cfg-logout-form" method="post" action="/api/auth/logout">
              <button className="cfg-btn-logout" type="submit">
                Cerrar sesión
              </button>
            </form>
          </div>
        </aside>

        <div className="cfg-columna-derecha">
          <section className="cfg-card" aria-labelledby="cfg-info-titulo">
            <h2 id="cfg-info-titulo">Información personal</h2>

            <form onSubmit={handleGuardarPerfil} noValidate>
              <div className="cfg-campo">
                <label htmlFor="nombre">
                  Nombre Completo{' '}
                  <span className="cfg-requerido" aria-hidden="true">
                    *
                  </span>
                </label>
                <div className={`cfg-input-grupo${erroresPerfil.nombre ? ' es-invalido' : ''}`}>
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                      <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                  </span>
                  <input
                    type="text"
                    id="nombre"
                    name="nombre"
                    maxLength={ADMIN_NOMBRE_MAX}
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-describedby="nombre-error"
                    aria-invalid={Boolean(erroresPerfil.nombre)}
                  />
                </div>
                <span id="nombre-error" className="cfg-error">
                  {erroresPerfil.nombre ?? ''}
                </span>
              </div>

              <div className="cfg-campo">
                <label htmlFor="correo_contacto">Correo Electrónico</label>
                <div
                  className={`cfg-input-grupo${erroresPerfil.correo_contacto ? ' es-invalido' : ''}`}
                >
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                      <polyline points="22,6 12,13 2,6"></polyline>
                    </svg>
                  </span>
                  <input
                    type="email"
                    id="correo_contacto"
                    name="correo_contacto"
                    maxLength={ADMIN_CORREO_MAX}
                    required
                    value={correoContacto}
                    onChange={(e) => setCorreoContacto(e.target.value)}
                    aria-describedby="correo-error"
                    aria-invalid={Boolean(erroresPerfil.correo_contacto)}
                  />
                </div>
                <span id="correo-error" className="cfg-error">
                  {erroresPerfil.correo_contacto ?? ''}
                </span>
              </div>

              <div className="cfg-campo">
                <label htmlFor="telefono_contacto">Teléfono</label>
                <div
                  className={`cfg-input-grupo${erroresPerfil.telefono_contacto ? ' es-invalido' : ''}`}
                >
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
                    </svg>
                  </span>
                  <input
                    type="tel"
                    id="telefono_contacto"
                    name="telefono_contacto"
                    maxLength={ADMIN_TELEFONO_MAX}
                    required
                    value={telefonoContacto}
                    onChange={(e) => setTelefonoContacto(e.target.value)}
                    aria-describedby="telefono-error"
                    aria-invalid={Boolean(erroresPerfil.telefono_contacto)}
                  />
                </div>
                <span id="telefono-error" className="cfg-error">
                  {erroresPerfil.telefono_contacto ?? ''}
                </span>
              </div>

              <div className="cfg-card-pie">
                <span className="cfg-actualizacion">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>Última actualización: {ultimaActualizacion}</span>
                </span>

                <div className="cfg-acciones">
                  <button
                    className="cfg-btn-descartar"
                    type="button"
                    onClick={handleDescartarPerfil}
                  >
                    Descartar
                  </button>
                  <button className="cfg-btn-guardar" type="submit" disabled={guardandoPerfil}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                      <polyline points="17 21 17 13 7 13 7 21"></polyline>
                      <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                    <span>{guardandoPerfil ? 'Guardando...' : 'Guardar'}</span>
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="cfg-card" aria-labelledby="cfg-pass-titulo">
            <h2 id="cfg-pass-titulo">Cambiar contraseña</h2>
            <p className="cfg-card-desc">
              Actualiza la contraseña con la que inicias sesión en este panel (mínimo{' '}
              {ADMIN_PASSWORD_MIN} caracteres).
            </p>

            <form onSubmit={handleCambiarPassword} autoComplete="off" noValidate>
              <div className="cfg-campo">
                <label htmlFor="password_actual">
                  Contraseña actual{' '}
                  <span className="cfg-requerido" aria-hidden="true">
                    *
                  </span>
                </label>
                <div
                  className={`cfg-input-grupo${erroresPassword.password_actual ? ' es-invalido' : ''}`}
                >
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                  </span>
                  <input
                    type="password"
                    id="password_actual"
                    name="password_actual"
                    required
                    autoComplete="current-password"
                    value={passwordActual}
                    onChange={(e) => setPasswordActual(e.target.value)}
                    aria-describedby="password-actual-error"
                    aria-invalid={Boolean(erroresPassword.password_actual)}
                  />
                </div>
                <span id="password-actual-error" className="cfg-error">
                  {erroresPassword.password_actual ?? ''}
                </span>
              </div>

              <div className="cfg-campo">
                <label htmlFor="password_nueva">
                  Nueva contraseña{' '}
                  <span className="cfg-requerido" aria-hidden="true">
                    *
                  </span>
                </label>
                <div
                  className={`cfg-input-grupo${erroresPassword.password_nueva ? ' es-invalido' : ''}`}
                >
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                  </span>
                  <input
                    type="password"
                    id="password_nueva"
                    name="password_nueva"
                    required
                    minLength={ADMIN_PASSWORD_MIN}
                    maxLength={ADMIN_PASSWORD_MAX}
                    autoComplete="new-password"
                    value={passwordNueva}
                    onChange={(e) => setPasswordNueva(e.target.value)}
                    aria-describedby="password-nueva-error"
                    aria-invalid={Boolean(erroresPassword.password_nueva)}
                  />
                </div>
                <span id="password-nueva-error" className="cfg-error">
                  {erroresPassword.password_nueva ?? ''}
                </span>
              </div>

              <div className="cfg-campo">
                <label htmlFor="password_confirmar">
                  Confirmar nueva contraseña{' '}
                  <span className="cfg-requerido" aria-hidden="true">
                    *
                  </span>
                </label>
                <div
                  className={`cfg-input-grupo${erroresPassword.password_confirmar ? ' es-invalido' : ''}`}
                >
                  <span className="cfg-input-icono" aria-hidden="true">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                  </span>
                  <input
                    type="password"
                    id="password_confirmar"
                    name="password_confirmar"
                    required
                    minLength={ADMIN_PASSWORD_MIN}
                    maxLength={ADMIN_PASSWORD_MAX}
                    autoComplete="new-password"
                    value={passwordConfirmar}
                    onChange={(e) => setPasswordConfirmar(e.target.value)}
                    aria-describedby="password-confirmar-error"
                    aria-invalid={Boolean(erroresPassword.password_confirmar)}
                  />
                </div>
                <span id="password-confirmar-error" className="cfg-error">
                  {erroresPassword.password_confirmar ?? ''}
                </span>
              </div>

              <div className="cfg-card-pie cfg-card-pie-derecha">
                <button className="cfg-btn-guardar" type="submit" disabled={guardandoPass}>
                  {guardandoPass ? 'Actualizando...' : 'Actualizar contraseña'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </section>
  );
}
