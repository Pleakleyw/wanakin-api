import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import {
  createParamDecorator,
  type ExecutionContext,
  Logger,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Cabecera con la que el proyecto (y la respuesta) identifican una petición de punta a punta. */
export const CABECERA_CORRELACION = 'x-correlation-id';

// Se valida antes de usarla: termina en logs y en cabeceras de respuesta.
const FORMATO_VALIDO = /^[A-Za-z0-9._-]{1,128}$/;

interface ContextoPeticion {
  readonly correlationId: string;
}

// Un contexto por petición, aislado aunque Vercel atienda varias a la vez en la misma instancia.
const contexto = new AsyncLocalStorage<ContextoPeticion>();

const logger = new Logger('Peticion');

/** El correlationId de la petición en curso, si hay una (lo usa el logger en cada línea). */
export function correlationIdActual(): string | undefined {
  return contexto.getStore()?.correlationId;
}

/**
 * Corre `fn` dentro del contexto de un correlationId. Para trabajo que no nace de una
 * petición HTTP propia (p. ej. un reintento que dispara QStash con el id del envío original).
 */
export function conCorrelacion<T>(correlationId: string, fn: () => T): T {
  return contexto.run({ correlationId }, fn);
}

/** El correlationId guardado en la respuesta: no depende del contexto asíncrono. */
export function correlationIdDe(res: Response): string {
  return (
    (res.locals.correlationId as string | undefined) ??
    correlationIdActual() ??
    'sin-correlacion'
  );
}

/** La ruta sin la query string, que puede traer datos personales. */
export function rutaSinQuery(req: Request): string {
  return (req.originalUrl ?? req.url ?? '').split(/[?#]/)[0];
}

/**
 * Primer middleware de la app (antes que el lector del cuerpo y que los guards): usa el
 * `x-correlation-id` del cliente si es válido o genera uno, lo devuelve en la respuesta y
 * escribe una línea de log al terminar. Nunca registra el cuerpo, las cabeceras ni la query.
 */
export function middlewareCorrelacion(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const recibido = req.header(CABECERA_CORRELACION);
  const correlationId =
    recibido && FORMATO_VALIDO.test(recibido) ? recibido : randomUUID();
  res.locals.correlationId = correlationId;
  res.setHeader(CABECERA_CORRELACION, correlationId);

  const inicio = performance.now();
  const datos = () => ({
    correlationId,
    metodo: req.method,
    ruta: rutaSinQuery(req),
    estado: res.statusCode,
    ms: Math.round(performance.now() - inicio),
  });
  res.once('finish', () => logger.log('Petición atendida', datos()));
  // 'close' sin 'finish': el cliente cortó la conexión antes de recibir la respuesta.
  res.once('close', () => {
    if (!res.writableFinished)
      logger.warn('Petición cortada por el cliente', datos());
  });

  contexto.run({ correlationId }, next);
}

/**
 * Vuelve a entrar al contexto después de leer el cuerpo: el lector del cuerpo avisa
 * desde eventos del socket, que no siempre conservan el contexto asíncrono.
 */
export function middlewareContexto(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  contexto.run({ correlationId: correlationIdDe(res) }, next);
}

/**
 * Lleva el correlationId a un controlador: `@IdCorrelacion() correlationId: string`
 * (para guardarlo en la base, como hará el Envío en el paso 8).
 */
export const IdCorrelacion = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext) =>
    correlationIdDe(ctx.switchToHttp().getResponse<Response>()),
);
