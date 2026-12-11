import { HttpException } from '@nestjs/common';

/** Códigos de error de la API (DISENO.md §8). El código es estable; el mensaje es para personas. */
export type CodigoError =
  | 'DATOS_INVALIDOS'
  | 'NO_AUTENTICADO'
  | 'SIN_PERMISO'
  | 'NO_ENCONTRADO'
  | 'YA_EXISTE'
  | 'IDEMPOTENCIA_CONFLICTO'
  | 'CUERPO_DEMASIADO_GRANDE'
  | 'VARIABLE_FALTANTE'
  | 'CONTACTO_SIN_TELEGRAM'
  | 'CONTACTO_SIN_CORREO'
  | 'PROYECTO_SIN_BOT'
  | 'PLANTILLA_SIN_CANAL'
  | 'ENLACE_INVALIDO'
  | 'MENSAJE_DEMASIADO_LARGO'
  | 'LIMITE_REINTENTOS'
  | 'LIMITE_CLAVES'
  | 'DEMASIADAS_PETICIONES'
  | 'ERROR_INTERNO'
  | 'SERVICIO_NO_DISPONIBLE';

/**
 * El error que lanza el código de Wanakin. El filtro global lo responde como
 * `{ error: { codigo, mensaje, detalles?, correlationId } }`.
 *
 * Ejemplo: `throw new ErrorApi(422, 'VARIABLE_FALTANTE', "Falta la variable 'talla'", { faltantes: ['talla'] })`
 */
export class ErrorApi extends HttpException {
  constructor(
    estado: number,
    readonly codigo: CodigoError,
    readonly mensaje: string,
    readonly detalles?: Record<string, unknown>,
  ) {
    super({ codigo, mensaje, detalles }, estado);
  }
}
