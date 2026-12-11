import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  middlewareContexto,
  middlewareCorrelacion,
} from './comun/correlacion.js';
import { FiltroErrores } from './comun/filtro-errores.js';
import { configurarSwagger } from './swagger.js';

/** Tamaño máximo del cuerpo JSON: cabe una plantilla de correo de 100 KB con su envoltorio. */
export const LIMITE_CUERPO = '256kb';

/**
 * Todo lo que la app necesita además de sus módulos. La usan main.ts y las pruebas e2e,
 * así que las pruebas ejercitan exactamente lo mismo que producción.
 *
 * La app debe crearse con `bodyParser: false`: el cuerpo se lee aquí, después del
 * middleware de correlación, para que un JSON roto o un cuerpo enorme también respondan
 * con su correlationId y queden en el log.
 */
export function configurarApp(app: NestExpressApplication): void {
  // Vercel está delante: la IP real del cliente viene en X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use(middlewareCorrelacion);
  app.useBodyParser('json', { limit: LIMITE_CUERPO });
  app.use(middlewareContexto);
  // Valida con Zod cada @Body/@Param/@Query que declare { schema }: 400 con la lista de problemas.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new FiltroErrores());
  configurarSwagger(app);
}
