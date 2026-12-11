import { Logger } from '@nestjs/common';
import type { Redis } from '@upstash/redis';
import { limpiarTexto } from '../logger.js';
import {
  Limitador,
  LimitadorMemoria,
  type OpcionesLimite,
  type ResultadoLimite,
} from './limitador.js';

/** Lo poco de @upstash/redis que se usa (así los tests pueden pasar uno falso). */
export type ClienteRedis = Pick<Redis, 'pipeline'>;

/**
 * Ventana fija en Upstash Redis, compartida por todas las instancias de Vercel.
 * Un solo viaje: INCR + EXPIRE NX (el vencimiento se fija solo la primera vez) + TTL.
 */
export class LimitadorRedis extends Limitador {
  private readonly logger = new Logger('Limites');
  private readonly respaldo = new LimitadorMemoria();

  constructor(private readonly redis: ClienteRedis) {
    super();
  }

  async consumir(
    clave: string,
    limite: number,
    ventanaSeg: number,
    opciones: OpcionesLimite = {},
  ): Promise<ResultadoLimite> {
    const llave = `limite:${clave}`;
    try {
      const [cuenta, , ttl] = await this.redis
        .pipeline()
        .incr(llave)
        .expire(llave, ventanaSeg, 'NX')
        .ttl(llave)
        .exec<[number, number, number]>();
      return {
        permitido: cuenta <= limite,
        reintentarEnSeg: ttl > 0 ? ttl : ventanaSeg,
      };
    } catch (error) {
      this.logger.error('Redis no respondió; se deja pasar la petición', {
        motivo: limpiarTexto(
          error instanceof Error ? error.message : String(error),
        ),
      });
      if (opciones.respaldoEnMemoria)
        return this.respaldo.consumir(
          clave,
          opciones.respaldoEnMemoria,
          ventanaSeg,
        );
      return { permitido: true, reintentarEnSeg: 0 };
    }
  }
}
