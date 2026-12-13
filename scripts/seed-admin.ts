import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq } from 'drizzle-orm';
import * as schema from '../src/db/schema';
import { hashPassword } from '../src/lib/password';

async function main() {
  const [, , nombreArg, correoArg, passwordArg] = process.argv;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Error: define DATABASE_URL en .env antes de ejecutar este script.');
    process.exit(1);
  }

  if (!nombreArg || !correoArg || !passwordArg) {
    console.error(
      'Uso: pnpm admin:seed "<Nombre Completo>" "<admin@afmcontadores.com>" "<contraseña-min-12-caracteres>"',
    );
    process.exit(1);
  }

  const nombre = nombreArg.trim();
  const correo = correoArg.trim().toLowerCase();
  const password = passwordArg;

  if (nombre.length === 0 || nombre.length > 100) {
    console.error('Error: el nombre debe tener entre 1 y 100 caracteres.');
    process.exit(1);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 150) {
    console.error('Error: ingresa un correo electrónico válido.');
    process.exit(1);
  }
  if (password.length < 12 || password.length > 128) {
    console.error('Error: la contraseña debe tener entre 12 y 128 caracteres.');
    process.exit(1);
  }

  const sql = neon(databaseUrl);
  const db = drizzle(sql, { schema });
  const passwordHash = await hashPassword(password);

  const [existing] = await db
    .select({ usuarioId: schema.usuarios.usuarioId })
    .from(schema.usuarios)
    .where(eq(schema.usuarios.correo, correo))
    .limit(1);

  if (existing) {
    await db
      .update(schema.usuarios)
      .set({ nombre, passwordHash })
      .where(eq(schema.usuarios.usuarioId, existing.usuarioId));
    console.log(`Administrador actualizado correctamente: ${correo} (ID ${existing.usuarioId})`);
  } else {
    const [created] = await db
      .insert(schema.usuarios)
      .values({ nombre, correo, passwordHash })
      .returning({ usuarioId: schema.usuarios.usuarioId });
    console.log(`Administrador creado correctamente: ${correo} (ID ${created.usuarioId})`);
  }

  await db
    .insert(schema.sitioConfig)
    .values([
      { clave: 'contacto_correo', valor: 'contacto@afmcontadores.com' },
      { clave: 'contacto_telefono', valor: '+52 921 255 2550' },
    ])
    .onConflictDoNothing();

  console.log('Configuración inicial del sitio verificada.');
}

main().catch((err) => {
  console.error('Error al ejecutar seed:', err);
  process.exit(1);
});
