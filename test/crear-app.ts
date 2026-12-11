import { PasswordHasher } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/configurar-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramApi } from '../src/telegram/telegram-api.js';
import { TelegramFalso } from './soporte/telegram-falso.js';

/** Hash barato para pruebas (el real cuesta ~0,3 s y 128 MiB). */
export const hasherDePrueba = new PasswordHasher({ logN: 10 });

/**
 * La app completa, configurada igual que en main.ts, con la base de datos simulada.
 * `ajustar` permite reemplazar más proveedores (p. ej. el repositorio de usuarios).
 */
export async function crearApp(
  opciones: {
    prisma?: object;
    controladores?: (new (...args: never[]) => unknown)[];
    /** Módulos de prueba extra (p. ej. uno con rutas /v1 que necesitan sus guards). */
    modulos?: (new (...args: never[]) => unknown)[];
    /** Telegram simulado (nunca se llama al real en las pruebas). */
    telegram?: TelegramApi;
    ajustar?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
  } = {},
): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({
    imports: [AppModule, ...(opciones.modulos ?? [])],
    controllers: opciones.controladores ?? [],
  })
    .overrideProvider(PrismaService)
    .useValue(
      opciones.prisma ?? { $queryRaw: vi.fn(), onModuleDestroy: vi.fn() },
    )
    .overrideProvider(PasswordHasher)
    .useValue(hasherDePrueba)
    .overrideProvider(TelegramApi)
    .useValue(opciones.telegram ?? new TelegramFalso());
  if (opciones.ajustar) builder = opciones.ajustar(builder);

  const modulo = await builder.compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: false,
  });
  configurarApp(app);
  await app.init();
  return app;
}
