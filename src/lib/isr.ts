/**
 * Tarifas de ISR 2026 para cálculo por periodo.
 * Anexo 8 de la RMF 2026, apartado B (tablas IV y V).
 */
export type PeriodicidadIsr = 'mensual' | 'quincenal';

export interface TramoIsr {
  limiteInferior: number;
  limiteSuperior: number;
  cuotaFija: number;
  porcentaje: number;
}

export interface ResultadoIsr {
  ingreso: number;
  periodicidad: PeriodicidadIsr;
  limiteInferior: number;
  cuotaFija: number;
  porcentaje: number;
  excedente: number;
  impuestoMarginal: number;
  isrAntesSubsidio: number;
}

export const PERIODOS_ISR: Record<PeriodicidadIsr, string> = {
  mensual: 'Mensual',
  quincenal: 'Quincenal (15 días)',
};

export const TARIFAS_ISR_2026: Record<PeriodicidadIsr, readonly TramoIsr[]> = {
  mensual: [
    { limiteInferior: 0.01, limiteSuperior: 844.59, cuotaFija: 0.0, porcentaje: 1.92 },
    { limiteInferior: 844.6, limiteSuperior: 7168.51, cuotaFija: 16.22, porcentaje: 6.4 },
    { limiteInferior: 7168.52, limiteSuperior: 12598.02, cuotaFija: 420.95, porcentaje: 10.88 },
    { limiteInferior: 12598.03, limiteSuperior: 14644.64, cuotaFija: 1011.68, porcentaje: 16.0 },
    { limiteInferior: 14644.65, limiteSuperior: 17533.64, cuotaFija: 1339.14, porcentaje: 17.92 },
    { limiteInferior: 17533.65, limiteSuperior: 35362.83, cuotaFija: 1856.84, porcentaje: 21.36 },
    { limiteInferior: 35362.84, limiteSuperior: 55736.68, cuotaFija: 5665.16, porcentaje: 23.52 },
    { limiteInferior: 55736.69, limiteSuperior: 106410.5, cuotaFija: 10457.09, porcentaje: 30.0 },
    { limiteInferior: 106410.51, limiteSuperior: 141880.66, cuotaFija: 25659.23, porcentaje: 32.0 },
    { limiteInferior: 141880.67, limiteSuperior: 425641.99, cuotaFija: 37009.69, porcentaje: 34.0 },
    { limiteInferior: 425642.0, limiteSuperior: Number.POSITIVE_INFINITY, cuotaFija: 133488.54, porcentaje: 35.0 },
  ],
  quincenal: [
    { limiteInferior: 0.01, limiteSuperior: 416.7, cuotaFija: 0.0, porcentaje: 1.92 },
    { limiteInferior: 416.71, limiteSuperior: 3537.15, cuotaFija: 7.95, porcentaje: 6.4 },
    { limiteInferior: 3537.16, limiteSuperior: 6216.15, cuotaFija: 207.75, porcentaje: 10.88 },
    { limiteInferior: 6216.16, limiteSuperior: 7225.95, cuotaFija: 499.2, porcentaje: 16.0 },
    { limiteInferior: 7225.96, limiteSuperior: 8651.4, cuotaFija: 660.75, porcentaje: 17.92 },
    { limiteInferior: 8651.41, limiteSuperior: 17448.75, cuotaFija: 916.2, porcentaje: 21.36 },
    { limiteInferior: 17448.76, limiteSuperior: 27501.6, cuotaFija: 2795.25, porcentaje: 23.52 },
    { limiteInferior: 27501.61, limiteSuperior: 52505.25, cuotaFija: 5159.7, porcentaje: 30.0 },
    { limiteInferior: 52505.26, limiteSuperior: 70006.95, cuotaFija: 12660.75, porcentaje: 32.0 },
    { limiteInferior: 70006.96, limiteSuperior: 210020.7, cuotaFija: 18261.3, porcentaje: 34.0 },
    { limiteInferior: 210020.71, limiteSuperior: Number.POSITIVE_INFINITY, cuotaFija: 65866.05, porcentaje: 35.0 },
  ],
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcularIsr2026(
  ingresoRaw: number,
  periodicidad: PeriodicidadIsr,
): ResultadoIsr {
  const tabla = TARIFAS_ISR_2026[periodicidad];
  if (!tabla || !Number.isFinite(ingresoRaw) || ingresoRaw <= 0) {
    throw new Error('Ingreso o periodicidad no válidos.');
  }

  const ingreso = round2(ingresoRaw);
  const tramo = tabla.find(
    (row) => ingreso >= row.limiteInferior && ingreso <= row.limiteSuperior,
  );

  if (!tramo) {
    throw new Error('No se encontró una tarifa para este ingreso.');
  }

  const excedente = round2(ingreso - tramo.limiteInferior);
  const impuestoMarginal = round2((excedente * tramo.porcentaje) / 100);
  const isrAntesSubsidio = round2(tramo.cuotaFija + impuestoMarginal);

  return {
    ingreso,
    periodicidad,
    limiteInferior: tramo.limiteInferior,
    cuotaFija: tramo.cuotaFija,
    porcentaje: tramo.porcentaje,
    excedente,
    impuestoMarginal,
    isrAntesSubsidio,
  };
}

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMxn(value: number): string {
  return currencyFormatter.format(value);
}
