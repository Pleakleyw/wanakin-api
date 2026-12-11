import type { Response } from 'express';
import { ErrorApi } from '../error-api.js';
import type { Limitador, OpcionesLimite } from './limitador.js';

/** Consume una petición del límite; si se pasó, responde 429 con Retry-After. */
export async function exigirLimite(
  limitador: Limitador,
  respuesta: Response,
  {
    clave,
    limite,
    ventanaSeg,
    ...opciones
  }: { clave: string; limite: number; ventanaSeg: number } & OpcionesLimite,
): Promise<void> {
  const { permitido, reintentarEnSeg } = await limitador.consumir(
    clave,
    limite,
    ventanaSeg,
    opciones,
  );
  if (permitido) return;
  respuesta.setHeader('Retry-After', String(reintentarEnSeg));
  throw new ErrorApi(
    429,
    'DEMASIADAS_PETICIONES',
    `Demasiadas peticiones; vuelve a intentar en ${reintentarEnSeg} s`,
    {
      reintentarEnSeg,
    },
  );
}
