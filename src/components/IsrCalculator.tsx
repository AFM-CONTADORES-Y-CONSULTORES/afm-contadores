import { useState, type SyntheticEvent } from 'react';
import {
  calcularIsr2026,
  formatMxn,
  PERIODOS_ISR,
  type PeriodicidadIsr,
  type ResultadoIsr,
} from '@/lib/isr';
import styles from './IsrCalculator.module.css';

export default function IsrCalculator() {
  const [ingreso, setIngreso] = useState('');
  const [periodicidad, setPeriodicidad] = useState<PeriodicidadIsr>('mensual');
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<ResultadoIsr | null>(null);

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const limpio = ingreso.trim();

    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(limpio) || Number(limpio) <= 0) {
      setError('Ingresa un monto válido mayor que cero, con hasta dos decimales.');
      setResultado(null);
      return;
    }

    if (!(periodicidad in PERIODOS_ISR)) {
      setError('Selecciona una periodicidad válida.');
      setResultado(null);
      return;
    }

    try {
      const calc = calcularIsr2026(Number(limpio), periodicidad);
      setError('');
      setResultado(calc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo calcular el ISR.');
      setResultado(null);
    }
  }

  function handleBlur() {
    const limpio = ingreso.trim();
    if (!limpio) return;
    const numero = Number(limpio);
    if (Number.isFinite(numero) && numero >= 0 && numero <= 999999999.99) {
      setIngreso(numero.toFixed(2));
    }
  }

  function handleReset() {
    setIngreso('');
    setPeriodicidad('mensual');
    setError('');
    setResultado(null);
  }

  return (
    <section className="isr" id="calculadora-isr" aria-labelledby="isr-titulo">
      <div className="isr-encabezado">
        <h2 id="isr-titulo">Calculadora de ISR 2026</h2>
        <p>
          Obtén una estimación del ISR sobre tu sueldo según la tarifa mensual o de 15 días.
        </p>
      </div>

      <div className="isr-contenido">
        <section className="isr-formulario" aria-labelledby="isr-datos">
          <h3 id="isr-datos">Datos de tu ingreso</h3>
          <p className="isr-descripcion">
            Introduce el ingreso gravable del periodo antes de retenciones.
          </p>

          {error && (
            <p className="isr-alerta" role="alert">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="isr-campo">
              <label htmlFor="ingreso">
                Ingreso gravable (MXN) <span className="isr-requerido">*</span>
              </label>

              <div className="isr-monto">
                <span className="isr-simbolo" aria-hidden="true">
                  $
                </span>
                <input
                  type="number"
                  id="ingreso"
                  name="ingreso"
                  min="0.01"
                  max="999999999.99"
                  step="0.01"
                  placeholder="0.00"
                  value={ingreso}
                  onChange={(e) => setIngreso(e.target.value)}
                  onBlur={handleBlur}
                  required
                />
              </div>

              <small>Ingresa el monto gravable correspondiente al periodo.</small>
            </div>

            <div className="isr-campo">
              <label htmlFor="periodicidad">
                Periodicidad <span className="isr-requerido">*</span>
              </label>

              <select
                id="periodicidad"
                name="periodicidad"
                value={periodicidad}
                onChange={(e) => setPeriodicidad(e.target.value as PeriodicidadIsr)}
                required
              >
                {(Object.entries(PERIODOS_ISR) as [PeriodicidadIsr, string][]).map(
                  ([clave, nombre]) => (
                    <option key={clave} value={clave}>
                      {nombre}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className={styles.acciones}>
              <button type="submit" className="btn-enviar">
                Calcular ISR
              </button>
              {resultado && (
                <button type="button" className={styles.btnLimpiar} onClick={handleReset}>
                  Limpiar
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="isr-resultados" aria-labelledby="isr-resultado-titulo">
          <h3 id="isr-resultado-titulo">Resultado de la estimación</h3>

          <div className="isr-resultado-principal" aria-live="polite">
            <span>ISR según tarifa, antes de subsidio</span>
            <p className="isr-cantidad">
              {resultado ? formatMxn(resultado.isrAntesSubsidio) : '—'}
            </p>
            <span className="isr-estado">Tarifas de ISR 2026</span>
          </div>

          <dl className="isr-resumen">
            <div className="isr-resumen-fila">
              <dt>Ingreso gravable</dt>
              <dd>{resultado ? formatMxn(resultado.ingreso) : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Periodicidad</dt>
              <dd>{resultado ? PERIODOS_ISR[resultado.periodicidad] : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Límite inferior</dt>
              <dd>{resultado ? formatMxn(resultado.limiteInferior) : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Excedente</dt>
              <dd>{resultado ? formatMxn(resultado.excedente) : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Tasa marginal</dt>
              <dd>{resultado ? `${resultado.porcentaje.toFixed(2)}%` : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Impuesto marginal</dt>
              <dd>{resultado ? formatMxn(resultado.impuestoMarginal) : '—'}</dd>
            </div>
            <div className="isr-resumen-fila">
              <dt>Cuota fija</dt>
              <dd>{resultado ? formatMxn(resultado.cuotaFija) : '—'}</dd>
            </div>
          </dl>

          <p className={styles.nota}>
            Estimación informativa basada en el Anexo 8 de la RMF 2026 (tablas IV y V), antes de
            subsidio al empleo y ajustes anuales.
          </p>
        </section>
      </div>
    </section>
  );
}
