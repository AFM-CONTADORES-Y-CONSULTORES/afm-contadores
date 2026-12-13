import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const usuarios = pgTable('usuarios', {
  usuarioId: serial('usuario_id').primaryKey(),
  nombre: varchar('nombre', { length: 100 }).notNull(),
  correo: varchar('correo', { length: 150 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  foto: text('foto'),
  fotoPublicId: text('foto_public_id'),
  creadoEn: timestamp('creado_en', { withTimezone: true }).defaultNow().notNull(),
});

export const articulos = pgTable(
  'articulos',
  {
    articuloId: serial('articulo_id').primaryKey(),
    usuarioId: integer('usuario_id').references(() => usuarios.usuarioId, {
      onDelete: 'set null',
    }),
    titulo: varchar('titulo', { length: 70 }).notNull(),
    slug: varchar('slug', { length: 180 }).notNull().unique(),
    resumen: varchar('resumen', { length: 140 }).notNull().default(''),
    minutosLectura: integer('minutos_lectura').notNull().default(1),
    contenidoJson: jsonb('contenido_json'),
    contenidoHtml: text('contenido_html').notNull().default(''),
    imagen: text('imagen'),
    imagenPublicId: text('imagen_public_id'),
    publicado: boolean('publicado').notNull().default(false),
    publicadoEn: timestamp('publicado_en', { withTimezone: true }),
    creadoEn: timestamp('creado_en', { withTimezone: true }).defaultNow().notNull(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_articulos_publicado').on(table.publicado, table.publicadoEn, table.creadoEn),
    index('idx_articulos_usuario').on(table.usuarioId),
  ],
);

export const loginIntentos = pgTable(
  'login_intentos',
  {
    id: serial('id').primaryKey(),
    ip: varchar('ip', { length: 64 }).notNull(),
    creadoEn: timestamp('creado_en', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_login_intentos_ip').on(table.ip, table.creadoEn)],
);

export const sitioConfig = pgTable('sitio_config', {
  clave: varchar('clave', { length: 64 }).primaryKey(),
  valor: text('valor').notNull(),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).defaultNow().notNull(),
});

export type UsuarioRow = typeof usuarios.$inferSelect;
export type ArticuloRow = typeof articulos.$inferSelect;
export type SitioConfigRow = typeof sitioConfig.$inferSelect;
