-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('TELEGRAM', 'CORREO');

-- CreateEnum
CREATE TYPE "EstadoNotificacion" AS ENUM ('PROCESANDO', 'ENVIADA', 'REINTENTANDO', 'FALLIDA');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'ADMIN',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proyectos" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "telegramBotToken" TEXT,
    "telegramBotUsuario" TEXT,
    "telegramWebhookSecretoHash" TEXT,
    "correoRemitente" TEXT,
    "correoNombreRemitente" TEXT,
    "correoResponderA" TEXT,
    "limitePorMinuto" INTEGER NOT NULL DEFAULT 30,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proyectos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" UUID NOT NULL,
    "proyectoId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "prefijo" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "permisos" TEXT[],
    "ultimoUso" TIMESTAMP(3),
    "revocadaEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contactos" (
    "id" UUID NOT NULL,
    "proyectoId" UUID NOT NULL,
    "alias" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT,
    "telegramChatId" TEXT,
    "vinculadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminadoEn" TIMESTAMP(3),

    CONSTRAINT "contactos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codigos_vinculacion" (
    "id" UUID NOT NULL,
    "contactoId" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codigos_vinculacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plantillas" (
    "id" UUID NOT NULL,
    "proyectoId" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "telegramTexto" TEXT,
    "correoAsunto" TEXT,
    "correoHtml" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plantillas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envios" (
    "id" UUID NOT NULL,
    "proyectoId" UUID NOT NULL,
    "apiKeyId" UUID NOT NULL,
    "claveIdempotencia" TEXT NOT NULL,
    "huellaPeticion" TEXT NOT NULL,
    "plantillaClave" TEXT NOT NULL,
    "variables" JSONB NOT NULL,
    "correlationId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "envios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" UUID NOT NULL,
    "envioId" UUID NOT NULL,
    "proyectoId" UUID NOT NULL,
    "contactoId" UUID NOT NULL,
    "canal" "Canal" NOT NULL,
    "asunto" TEXT,
    "mensaje" TEXT NOT NULL,
    "estado" "EstadoNotificacion" NOT NULL DEFAULT 'PROCESANDO',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "reintentosManuales" INTEGER NOT NULL DEFAULT 0,
    "proximoIntentoEn" TIMESTAMP(3),
    "bloqueadaHasta" TIMESTAMP(3),
    "ultimoError" TEXT,
    "correlationId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviadaEn" TIMESTAMP(3),

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "proyectos_slug_key" ON "proyectos"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_prefijo_key" ON "api_keys"("prefijo");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_hash_key" ON "api_keys"("hash");

-- CreateIndex
CREATE INDEX "api_keys_proyectoId_idx" ON "api_keys"("proyectoId");

-- CreateIndex
CREATE INDEX "contactos_proyectoId_creadoEn_id_idx" ON "contactos"("proyectoId", "creadoEn", "id");

-- CreateIndex
CREATE UNIQUE INDEX "contactos_proyectoId_alias_key" ON "contactos"("proyectoId", "alias") WHERE ("eliminadoEn" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "contactos_proyectoId_telegramChatId_key" ON "contactos"("proyectoId", "telegramChatId") WHERE ("eliminadoEn" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "codigos_vinculacion_codigo_key" ON "codigos_vinculacion"("codigo");

-- CreateIndex
CREATE INDEX "codigos_vinculacion_contactoId_idx" ON "codigos_vinculacion"("contactoId");

-- CreateIndex
CREATE INDEX "codigos_vinculacion_expiraEn_idx" ON "codigos_vinculacion"("expiraEn");

-- CreateIndex
CREATE UNIQUE INDEX "plantillas_proyectoId_clave_key" ON "plantillas"("proyectoId", "clave");

-- CreateIndex
CREATE INDEX "envios_proyectoId_creadoEn_idx" ON "envios"("proyectoId", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "envios_proyectoId_claveIdempotencia_key" ON "envios"("proyectoId", "claveIdempotencia");

-- CreateIndex
CREATE INDEX "notificaciones_envioId_idx" ON "notificaciones"("envioId");

-- CreateIndex
CREATE INDEX "notificaciones_proyectoId_creadoEn_id_idx" ON "notificaciones"("proyectoId", "creadoEn", "id");

-- CreateIndex
CREATE INDEX "notificaciones_proyectoId_estado_creadoEn_idx" ON "notificaciones"("proyectoId", "estado", "creadoEn");

-- CreateIndex
CREATE INDEX "notificaciones_proyectoId_contactoId_creadoEn_idx" ON "notificaciones"("proyectoId", "contactoId", "creadoEn");

-- CreateIndex
CREATE INDEX "notificaciones_estado_proximoIntentoEn_idx" ON "notificaciones"("estado", "proximoIntentoEn");

-- CreateIndex
CREATE INDEX "notificaciones_estado_bloqueadaHasta_idx" ON "notificaciones"("estado", "bloqueadaHasta");

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codigos_vinculacion" ADD CONSTRAINT "codigos_vinculacion_contactoId_fkey" FOREIGN KEY ("contactoId") REFERENCES "contactos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plantillas" ADD CONSTRAINT "plantillas_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios" ADD CONSTRAINT "envios_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios" ADD CONSTRAINT "envios_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "api_keys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_envioId_fkey" FOREIGN KEY ("envioId") REFERENCES "envios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "proyectos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_contactoId_fkey" FOREIGN KEY ("contactoId") REFERENCES "contactos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Reglas que Prisma no expresa en el schema (agregadas a mano).
-- Prisma no administra los CHECK, así que las migraciones futuras no los tocan.
-- ============================================================

-- Los emails se guardan siempre en minúsculas: "Ana@X.com" y "ana@x.com" son el mismo usuario.
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_email_minusculas" CHECK ("email" = lower("email"));

ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_limite_positivo" CHECK ("limitePorMinuto" > 0);

-- Una plantilla tiene al menos un canal, y el correo va completo (asunto + cuerpo) o no va.
ALTER TABLE "plantillas" ADD CONSTRAINT "plantillas_correo_completo"
  CHECK (("correoAsunto" IS NULL) = ("correoHtml" IS NULL));
ALTER TABLE "plantillas" ADD CONSTRAINT "plantillas_al_menos_un_canal"
  CHECK ("telegramTexto" IS NOT NULL OR "correoHtml" IS NOT NULL);

ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_intentos_validos"
  CHECK ("intentos" >= 0 AND "reintentosManuales" BETWEEN 0 AND 3);
