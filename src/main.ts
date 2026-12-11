import 'reflect-metadata';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configurarSwagger } from './swagger.js';

/** Campos que nunca se escriben en los logs (secretos y datos personales). */
const CAMPOS_OCULTOS = [
  'password',
  'passwordHash',
  'authorization',
  'cookie',
  'x-api-key',
  'apiKey',
  'token',
  'telegramBotToken',
  'secreto',
  'telegramWebhookSecretoHash',
  'email',
  'telegramChatId',
];

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({
      // En producción, una línea JSON por log (Vercel los recoge de stdout).
      json: process.env.NODE_ENV === 'production',
      redact: CAMPOS_OCULTOS,
    }),
  });

  // Vercel está delante: la IP real del cliente viene en X-Forwarded-For.
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  configurarSwagger(app);

  await app.listen(process.env.PORT ?? 3000);
}

// Sin await: en Vercel, listen() lo intercepta la plataforma y su promesa puede no
// resolverse nunca; con un await arriba, el módulo no terminaría de cargar.
bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar Wanakin', error);
  process.exit(1);
});
