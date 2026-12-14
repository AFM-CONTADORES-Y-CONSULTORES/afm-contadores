export type RuntimeEnv = object;

/**
 * Reads an environment variable in both Cloudflare Pages (locals.runtime.env)
 * and local Astro dev (import.meta.env / process.env).
 */
export function getEnvVar(runtimeEnv: RuntimeEnv | undefined, key: string): string {
  const fromRuntime = (runtimeEnv as Record<string, unknown> | undefined)?.[key];
  if (typeof fromRuntime === 'string' && fromRuntime.length > 0) {
    return fromRuntime;
  }

  const fromImportMeta = (import.meta.env as Record<string, unknown>)[key];
  if (typeof fromImportMeta === 'string' && fromImportMeta.length > 0) {
    return fromImportMeta;
  }

  if (typeof process !== 'undefined' && process.env) {
    const fromProcess = process.env[key];
    if (typeof fromProcess === 'string' && fromProcess.length > 0) {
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
