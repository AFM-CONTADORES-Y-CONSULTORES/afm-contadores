import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';
import { getEnvVar, requireEnvVar, type RuntimeEnv } from '@/lib/env';

export type AppDatabase = NeonHttpDatabase<typeof schema>;

export function hasDatabaseConfig(runtimeEnv?: RuntimeEnv): boolean {
  return getEnvVar(runtimeEnv, 'DATABASE_URL').length > 0;
}

/**
 * Creates a stateless HTTP Neon + Drizzle database client.
 * Compatible with Cloudflare Pages / Workers Edge V8 runtime without TCP sockets.
 */
export function getDb(runtimeEnv?: RuntimeEnv): AppDatabase {
  const databaseUrl = requireEnvVar(runtimeEnv, 'DATABASE_URL');
  const sql = neon(databaseUrl);
  return drizzle(sql, { schema });
}
