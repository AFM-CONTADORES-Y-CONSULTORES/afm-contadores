import { inArray } from 'drizzle-orm';
import { getDb, hasDatabaseConfig } from '@/db';
import { sitioConfig } from '@/db/schema';
import type { RuntimeEnv } from '@/lib/env';

export const DEFAULT_CONTACT_EMAIL = 'contacto@afmcontadores.com';
export const DEFAULT_CONTACT_PHONE = '+52 921 255 2550';

export interface SiteContactInfo {
  correo: string;
  telefono: string;
  telefonoLocal: string;
  telefonoIntl: string;
  telefonoHref: string;
  whatsappHref: string;
  actualizadoEn: Date | null;
}

export function parsePhoneParts(rawPhone: string): {
  valor: string;
  local: string;
  intl: string;
  telHref: string;
  waHref: string;
} {
  const limpio = rawPhone.trim();
  const digitos = limpio.replace(/\D+/g, '');

  let digitosIntl = digitos;
  let local = limpio;
  let intl = limpio;

  if (digitos.length === 10) {
    digitosIntl = `52${digitos}`;
    local = limpio;
    intl = `+52 ${limpio}`;
  } else if (digitos.length === 12 && digitos.startsWith('52')) {
    digitosIntl = digitos;
    const sinLada = limpio.replace(/^\+?52[\s-]*/, '').trim();
    local = sinLada || limpio;
    intl = limpio;
  }

  return {
    valor: limpio,
    local,
    intl,
    telHref: digitosIntl ? `tel:+${digitosIntl}` : '',
    waHref: digitosIntl ? `https://wa.me/${digitosIntl}` : '',
  };
}

export async function getSiteContact(runtimeEnv?: RuntimeEnv): Promise<SiteContactInfo> {
  let correo = DEFAULT_CONTACT_EMAIL;
  let telefono = DEFAULT_CONTACT_PHONE;
  let actualizadoEn: Date | null = null;

  if (hasDatabaseConfig(runtimeEnv)) {
    try {
      const db = getDb(runtimeEnv);
      const rows = await db
        .select()
        .from(sitioConfig)
        .where(inArray(sitioConfig.clave, ['contacto_correo', 'contacto_telefono']));

      for (const row of rows) {
        const valor = row.valor.trim();
        if (row.clave === 'contacto_correo' && valor) {
          correo = valor;
        } else if (row.clave === 'contacto_telefono' && valor) {
          telefono = valor;
        }
        if (row.actualizadoEn && (!actualizadoEn || row.actualizadoEn > actualizadoEn)) {
          actualizadoEn = row.actualizadoEn;
        }
      }
    } catch (error) {
      console.error('Error al leer sitio_config:', error);
    }
  }

  const tel = parsePhoneParts(telefono);
  return {
    correo,
    telefono: tel.valor,
    telefonoLocal: tel.local,
    telefonoIntl: tel.intl,
    telefonoHref: tel.telHref,
    whatsappHref: tel.waHref,
    actualizadoEn,
  };
}
