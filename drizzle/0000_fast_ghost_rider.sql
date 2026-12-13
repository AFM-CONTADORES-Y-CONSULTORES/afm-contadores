CREATE TABLE "articulos" (
	"articulo_id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer,
	"titulo" varchar(70) NOT NULL,
	"slug" varchar(180) NOT NULL,
	"resumen" varchar(140) DEFAULT '' NOT NULL,
	"minutos_lectura" integer DEFAULT 1 NOT NULL,
	"contenido_json" jsonb,
	"contenido_html" text DEFAULT '' NOT NULL,
	"imagen" text,
	"imagen_public_id" text,
	"publicado" boolean DEFAULT false NOT NULL,
	"publicado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "articulos_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "login_intentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"ip" varchar(64) NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sitio_config" (
	"clave" varchar(64) PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"usuario_id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"correo" varchar(150) NOT NULL,
	"password_hash" text NOT NULL,
	"foto" text,
	"foto_public_id" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_correo_unique" UNIQUE("correo")
);
--> statement-breakpoint
ALTER TABLE "articulos" ADD CONSTRAINT "articulos_usuario_id_usuarios_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("usuario_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_articulos_publicado" ON "articulos" USING btree ("publicado","publicado_en","creado_en");--> statement-breakpoint
CREATE INDEX "idx_articulos_usuario" ON "articulos" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "idx_login_intentos_ip" ON "login_intentos" USING btree ("ip","creado_en");