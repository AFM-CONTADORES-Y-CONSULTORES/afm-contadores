import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import styles from './ContactForm.module.css';

interface ContactFormProps {
  web3formsAccessKey: string;
  hcaptchaSitekey?: string;
}

const SERVICIOS_OPCIONES: Record<string, string> = {
  auditoria: 'Auditoría & Compliance',
  fiscal: 'Fiscal',
  legal: 'Legal',
  bps: 'Business Process Solutions',
  servicio: 'Servicio / prácticas profesionales',
};

declare global {
  interface Window {
    hcaptcha?: {
      render: (
        container: HTMLElement,
        params: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback': () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

export default function ContactForm({
  web3formsAccessKey,
  hcaptchaSitekey = '',
}: ContactFormProps) {
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [servicio, setServicio] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [privacidad, setPrivacidad] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [hcaptchaToken, setHcaptchaToken] = useState('');
  const hcaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const hcaptchaWidgetIdRef = useRef<string | undefined>(undefined);

  const [errores, setErrores] = useState<string[]>([]);
  const [exito, setExito] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!hcaptchaSitekey || !hcaptchaContainerRef.current) return;

    const renderWidget = () => {
      if (!window.hcaptcha || !hcaptchaContainerRef.current || hcaptchaWidgetIdRef.current) {
        return;
      }
      hcaptchaWidgetIdRef.current = window.hcaptcha.render(hcaptchaContainerRef.current, {
        sitekey: hcaptchaSitekey,
        callback: (token: string) => setHcaptchaToken(token),
        'expired-callback': () => setHcaptchaToken(''),
      });
    };

    if (window.hcaptcha) {
      renderWidget();
      return;
    }

    const scriptId = 'afm-hcaptcha-script';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&hl=es';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const onLoad = () => renderWidget();
    script.addEventListener('load', onLoad);
    return () => {
      script?.removeEventListener('load', onLoad);
    };
  }, [hcaptchaSitekey]);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setExito('');

    // Honeypot: silently pretend success for bots.
    if (honeypot.trim() !== '') {
      setExito(
        'Tu consulta ha sido enviada con éxito. Nos pondremos en contacto contigo a la brevedad.',
      );
      return;
    }

    const listaErrores: string[] = [];
    const nombreLimpio = nombre.trim();
    const correoLimpio = correo.trim();
    const telefonoLimpio = telefono.trim();
    const mensajeLimpio = mensaje.trim();

    if (!nombreLimpio || nombreLimpio.length > 120) {
      listaErrores.push('Ingresa tu nombre completo.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      listaErrores.push('Ingresa un correo electrónico válido.');
    }
    if (telefonoLimpio && telefonoLimpio.length > 15) {
      listaErrores.push('El número de teléfono es demasiado largo.');
    }
    if (!(servicio in SERVICIOS_OPCIONES)) {
      listaErrores.push('Selecciona un servicio de interés válido.');
    }
    if (!mensajeLimpio || mensajeLimpio.length > 3000) {
      listaErrores.push('Escribe el mensaje o resumen de tu consulta.');
    }
    if (!privacidad) {
      listaErrores.push('Debes aceptar la política de tratamiento de datos personales.');
    }
    if (hcaptchaSitekey && !hcaptchaToken) {
      listaErrores.push('Completa la verificación de seguridad (hCaptcha) antes de enviar.');
    }

    if (listaErrores.length > 0) {
      setErrores(listaErrores);
      return;
    }

    if (!web3formsAccessKey) {
      setErrores([
        'El formulario aún no tiene configurada la clave de Web3Forms. Contáctanos por WhatsApp o correo directo.',
      ]);
      return;
    }

    setErrores([]);
    setEnviando(true);

    try {
      const servicioNombre = SERVICIOS_OPCIONES[servicio];
      const payload: Record<string, string | boolean> = {
        access_key: web3formsAccessKey,
        subject: `Nueva consulta web: ${servicioNombre} — ${nombreLimpio}`,
        from_name: 'AFM Contadores — Sitio Web',
        replyto: correoLimpio,
        name: nombreLimpio,
        email: correoLimpio,
        telefono: telefonoLimpio || 'No proporcionado',
        servicio: servicioNombre,
        message: mensajeLimpio,
        botcheck: false,
      };

      if (hcaptchaSitekey && hcaptchaToken) {
        payload['h-captcha-response'] = hcaptchaToken;
      }

      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'No se pudo procesar el envío.');
      }

      setExito(
        'Tu consulta ha sido enviada con éxito. Nos pondremos en contacto contigo a la brevedad.',
      );
      setNombre('');
      setCorreo('');
      setTelefono('');
      setServicio('');
      setMensaje('');
      setPrivacidad(false);
      setHcaptchaToken('');
      if (window.hcaptcha && hcaptchaWidgetIdRef.current) {
        window.hcaptcha.reset(hcaptchaWidgetIdRef.current);
      }
    } catch {
      setErrores([
        'No se pudo enviar el mensaje en este momento. Por favor inténtalo más tarde o contáctanos por WhatsApp.',
      ]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <article className="contacto-formulario">
      <h3>Solicite su Asesoría Personalizada</h3>

      {!web3formsAccessKey && (
        <p className={styles.avisoConfig} role="note">
          Pendiente configurar <code>PUBLIC_WEB3FORMS_ACCESS_KEY</code> en Cloudflare Pages para
          activar los envíos del formulario.
        </p>
      )}

      {exito && (
        <div className="alerta-exito" role="status">
          <p>{exito}</p>
        </div>
      )}

      {errores.length > 0 && (
        <div className="alerta-error" role="alert">
          {errores.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="form-contacto" noValidate>
        <div className="campo-verificacion" aria-hidden="true">
          <label htmlFor="sitio_web">Sitio web</label>
          <input
            type="text"
            id="sitio_web"
            name="botcheck"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        <div className="form-fila">
          <div className="form-campo">
            <label htmlFor="nombre">
              Nombre Completo <span className="requerido">*</span>
            </label>
            <input
              type="text"
              id="nombre"
              name="nombre"
              placeholder="Nombre completo"
              maxLength={120}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>

          <div className="form-campo">
            <label htmlFor="correo">
              Correo Electrónico <span className="requerido">*</span>
            </label>
            <input
              type="email"
              id="correo"
              name="correo"
              placeholder="ejemplo@empresa.com"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="form-fila">
          <div className="form-campo">
            <label htmlFor="telefono">
              Número de teléfono <span className="opcional">(Opcional)</span>
            </label>
            <input
              type="tel"
              id="telefono"
              name="telefono"
              placeholder="+52 921 255 2550"
              maxLength={15}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
            />
          </div>

          <div className="form-campo">
            <label htmlFor="servicio">
              Servicio de Interés <span className="requerido">*</span>
            </label>
            <select
              id="servicio"
              name="servicio"
              value={servicio}
              onChange={(e) => setServicio(e.target.value)}
              required
            >
              <option value="" disabled>
                Seleccione un servicio...
              </option>
              {Object.entries(SERVICIOS_OPCIONES).map(([clave, etiqueta]) => (
                <option key={clave} value={clave}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-campo">
          <label htmlFor="mensaje">
            Mensaje de su consulta <span className="requerido">*</span>
          </label>
          <textarea
            id="mensaje"
            name="mensaje"
            rows={4}
            maxLength={3000}
            placeholder="Describa brevemente su situación, dudas tributarias o requerimiento contable..."
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            required
          />
        </div>

        <label className="form-check">
          <input
            type="checkbox"
            name="privacidad"
            checked={privacidad}
            onChange={(e) => setPrivacidad(e.target.checked)}
            required
          />
          <span>Acepto la política de tratamiento de datos personales</span>
        </label>

        {hcaptchaSitekey && (
          <div className={styles.hcaptchaWrapper}>
            <div ref={hcaptchaContainerRef} />
          </div>
        )}

        <button
          type="submit"
          className={`btn-enviar ${enviando ? styles.btnEnviando : ''}`}
          disabled={enviando}
        >
          <img src="/assets/img/icon-send.svg" alt="" width="16" height="14" />
          <span>{enviando ? 'Enviando...' : 'Enviar Consulta'}</span>
        </button>
      </form>
    </article>
  );
}
