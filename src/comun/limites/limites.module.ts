import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import { Limitador, LimitadorMemoria } from './limitador.js';
import { LimitadorRedis } from './limitador-redis.js';

/** Datos de Upstash: con los nombres de su panel o con los que pone la integración de Vercel. */
export function credencialesRedis(
  config: ConfigService,
): { url: string; token: string } | null {
  // Cada par completo, sin mezclar la URL de uno con el token del otro.
  for (const [url, token] of [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ]) {
    const par = {
      url: config.get<string>(url),
      token: config.get<string>(token),
    };
    if (par.url && par.token) return { url: par.url, token: par.token };
  }
  return null;
}

@Module({
  providers: [
    {
      provide: Limitador,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Limitador => {
        const credenciales = credencialesRedis(config);
        // Sin Redis (local o tests): en memoria. En producción el esquema de entorno lo exige.
        if (!credenciales) return new LimitadorMemoria();
        return new LimitadorRedis(
          new Redis({
            ...credenciales,
            // Sin reintentos y con 1 s como máximo: un límite nunca debe frenar la API.
            retry: { retries: 0 },
            signal: () => AbortSignal.timeout(1_000),
          }),
        );
      },
    },
  ],
  exports: [Limitador],
})
export class LimitesModule {}
