import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { correlationIdDe, rutaSinQuery } from './correlacion.js';
import { type CodigoError, ErrorApi } from './error-api.js';
import { limpiarTexto } from './logger.js';

/** Cuerpo de todas las respuestas de error. */
export interface CuerpoError {
  error: {
    codigo: CodigoError;
    mensaje: string;
    detalles?: Record<string, unknown>;
    correlationId: string;
  };
}

interface Traduccion {
  estado: number;
  codigo: CodigoError;
  mensaje: string;
  detalles?: Record<string, unknown>;
}

/** Para las excepciones de Nest y de Express (no lanzadas como ErrorApi): código y mensaje por estado. */
const POR_ESTADO: Record<number, [CodigoError, string]> = {
  400: ['DATOS_INVALIDOS', 'Los datos enviados no son válidos'],
  401: ['NO_AUTENTICADO', 'Falta la credencial o no es válida'],
  403: ['SIN_PERMISO', 'No tienes permiso para esta acción'],
  404: ['NO_ENCONTRADO', 'No existe lo que se pidió'],
  409: ['YA_EXISTE', 'Ya existe un registro con esos datos'],
  413: [
    'CUERPO_DEMASIADO_GRANDE',
    'El cuerpo de la petición es demasiado grande',
  ],
  429: ['DEMASIADAS_PETICIONES', 'Demasiadas peticiones; espera un momento'],
  503: ['SERVICIO_NO_DISPONIBLE', 'El servicio no está disponible por ahora'],
};

const ERROR_INTERNO: Traduccion = {
  estado: 500,
  codigo: 'ERROR_INTERNO',
  mensaje:
    'Ocurrió un error inesperado. Si se repite, comparte el correlationId.',
};

/**
 * Filtro global: toda respuesta de error sale con el mismo formato (DISENO.md §8).
 * Los errores inesperados se registran con su correlationId y responden un 500
 * genérico: el detalle interno nunca llega al cliente.
 */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly logger = new Logger('Errores');

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const correlationId = correlationIdDe(res);

    const t = traducir(excepcion, req);
    // Un ErrorApi 5xx (como el 503 de /salud) es a propósito y ya lo registró quien lo lanzó;
    // aquí van los inesperados, con su pila, que nunca llega al cliente.
    if (t.estado >= 500 && !(excepcion instanceof ErrorApi)) {
      this.logger.error('Error al atender la petición', {
        correlationId,
        metodo: req.method,
        ruta: rutaSinQuery(req),
        tipo: excepcion instanceof Error ? excepcion.name : typeof excepcion,
        motivo: limpiarTexto(
          excepcion instanceof Error ? excepcion.message : String(excepcion),
        ),
        pila:
          excepcion instanceof Error && excepcion.stack
            ? limpiarTexto(excepcion.stack)
            : undefined,
      });
    }

    // Si ya se empezó a responder (p. ej. un stream), no se puede cambiar el estado.
    if (res.headersSent) {
      res.end();
      return;
    }

    const cuerpo: CuerpoError = {
      error: {
        codigo: t.codigo,
        mensaje: t.mensaje,
        ...(t.detalles ? { detalles: t.detalles } : {}),
        correlationId,
      },
    };
    res.status(t.estado).json(cuerpo);
  }
}

export function traducir(excepcion: unknown, req: Request): Traduccion {
  if (excepcion instanceof ErrorApi) {
    return {
      estado: excepcion.getStatus(),
      codigo: excepcion.codigo,
      mensaje: excepcion.mensaje,
      detalles: excepcion.detalles,
    };
  }

  if (excepcion instanceof HttpException) {
    const estado = excepcion.getStatus();
    if (estado >= 500 && estado !== 503) return ERROR_INTERNO;
    const [codigo, mensaje] = POR_ESTADO[estado] ?? POR_ESTADO[400];
    const respuesta = excepcion.getResponse();
    const textos =
      typeof respuesta === 'string'
        ? respuesta
        : (respuesta as { message?: unknown }).message;

    // Validación (pipe de Zod): una lista de problemas, cada uno "campo: motivo".
    if (estado === 400 && Array.isArray(textos)) {
      return {
        estado,
        codigo,
        mensaje,
        detalles: { problemas: textos.map(String) },
      };
    }
    // Cuerpo que no es JSON, si llegara envuelto en una HttpException.
    if (
      estado === 400 &&
      tipoLectorCuerpo(excepcion) === 'entity.parse.failed'
    ) {
      return { estado, codigo, mensaje: 'El cuerpo no es un JSON válido' };
    }
    // Ruta que no existe (la responde el router de Nest con "Cannot GET /x").
    if (
      estado === 404 &&
      typeof textos === 'string' &&
      textos.startsWith('Cannot ')
    ) {
      return {
        estado,
        codigo,
        mensaje: `No existe la ruta ${req.method} ${rutaSinQuery(req)}`,
      };
    }
    return { estado, codigo, mensaje };
  }

  // Errores del lector del cuerpo (body-parser): no son HttpException. Se reconocen por su
  // `type`; cualquier otro error con `.status` (p. ej. de un cliente HTTP hacia Telegram o
  // Resend) es un fallo nuestro y debe salir como 500, no copiar el estado del proveedor.
  const tipo = tipoLectorCuerpo(excepcion);
  if (tipo && tipo in ERRORES_LECTOR_CUERPO) {
    const [estado, codigo, mensaje] = ERRORES_LECTOR_CUERPO[tipo];
    return { estado, codigo, mensaje };
  }

  return ERROR_INTERNO;
}

/** Errores de body-parser que son culpa del cliente, por su `type`. */
const ERRORES_LECTOR_CUERPO: Record<string, [number, CodigoError, string]> = {
  'entity.parse.failed': [
    400,
    'DATOS_INVALIDOS',
    'El cuerpo no es un JSON válido',
  ],
  'entity.too.large': [
    413,
    'CUERPO_DEMASIADO_GRANDE',
    'El cuerpo de la petición es demasiado grande',
  ],
  'entity.verify.failed': [400, 'DATOS_INVALIDOS', 'El cuerpo no es válido'],
  'request.size.invalid': [
    400,
    'DATOS_INVALIDOS',
    'El tamaño del cuerpo no coincide con Content-Length',
  ],
  'encoding.unsupported': [
    415,
    'DATOS_INVALIDOS',
    'La codificación del cuerpo no está soportada',
  ],
  'charset.unsupported': [
    415,
    'DATOS_INVALIDOS',
    'El juego de caracteres del cuerpo no está soportado',
  ],
  'request.aborted': [
    400,
    'DATOS_INVALIDOS',
    'El cliente cortó el envío del cuerpo',
  ],
};

function tipoLectorCuerpo(excepcion: unknown): string | undefined {
  const tipo = (e: unknown) => {
    const valor = (e as { type?: unknown } | null)?.type;
    return typeof valor === 'string' ? valor : undefined;
  };
  return (
    tipo(excepcion) ?? tipo((excepcion as { cause?: unknown } | null)?.cause)
  );
}
