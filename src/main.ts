import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { crearLogger } from './comun/logger.js';
import { configurarApp } from './configurar-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: crearLogger(),
    // El cuerpo lo lee configurarApp, después del middleware de correlación.
    bodyParser: false,
  });

  app.enableShutdownHooks();
  configurarApp(app);

  await app.listen(process.env.PORT ?? 3000);
}

// Sin await: en Vercel, listen() lo intercepta la plataforma y su promesa puede no
// resolverse nunca; con un await arriba, el módulo no terminaría de cargar.
bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar Wanakin', error);
  process.exit(1);
});
