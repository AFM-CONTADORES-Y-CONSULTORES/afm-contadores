export type RuntimeEnv = object;

function normalizeEnvValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/**
 * Reads an environment variable in both Cloudflare Pages (locals.runtime.env)
 * and local Astro dev (import.meta.env / process.env).
 * Handles numeric values because Cloudflare Pages parses pure-digit Text vars as numbers.
 */
export function getEnvVar(runtimeEnv: RuntimeEnv | undefined, key: string): string {
  const fromRuntime = normalizeEnvValue(
    (runtimeEnv as Record<string, unknown> | undefined)?.[key],
  );
  if (fromRuntime.length > 0) {
    return fromRuntime;
  }

  const fromImportMeta = normalizeEnvValue(
    (import.meta.env as Record<string, unknown>)[key],
  );
  if (fromImportMeta.length > 0) {
    return fromImportMeta;
  }

  if (typeof process !== 'undefined' && process.env) {
    const fromProcess = normalizeEnvValue(process.env[key]);
    if (fromProcess.length > 0) {
      return fromProcess;
    }
  }

  return '';
}

export function requireEnvVar(runtimeEnv: RuntimeEnv | undefined, key: string): string {
  const value = getEnvVar(runtimeEnv, key);
  if (!value) {
    throw new Error(`Falta configurar la variable de entorno obligatoria: ${key}`);
  }
  return value;
}
