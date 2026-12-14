const TIMEZONE = 'America/Mexico_City';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function getMexicoParts(date: Date): {
  year: number;
  month: number;
  day: number;
  timeText: string;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const timeText = `${get('hour')}:${get('minute')} ${get('dayPeriod')}`;

  return { year, month, day, timeText };
}

export function formatFechaEs(input: Date | string | null | undefined): string {
  if (!input) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';

  const { year, month, day } = getMexicoParts(date);
  const mesNombre = MESES[month - 1] ?? '';
  return `${day} de ${mesNombre} de ${year}`;
}

export function formatFechaActualizacion(input: Date | string | null | undefined): string {
  if (!input) return 'Sin cambios recientes';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return 'Sin cambios recientes';

  const target = getMexicoParts(date);
  const today = getMexicoParts(new Date());
  const yesterday = getMexicoParts(new Date(Date.now() - 24 * 60 * 60 * 1000));

  if (target.year === today.year && target.month === today.month && target.day === today.day) {
    return `Hoy a las ${target.timeText}`;
  }
  if (
    target.year === yesterday.year &&
    target.month === yesterday.month &&
    target.day === yesterday.day
  ) {
    return `Ayer a las ${target.timeText}`;
  }

  return `${formatFechaEs(date)}, ${target.timeText}`;
}
