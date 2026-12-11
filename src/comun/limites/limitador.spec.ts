import { Logger } from '@nestjs/common';
import { LimitadorMemoria } from './limitador.js';
import { type ClienteRedis, LimitadorRedis } from './limitador-redis.js';

describe('LimitadorMemoria', () => {
  it('deja pasar hasta el límite y se reinicia al vencer la ventana', async () => {
    let ahora = 0;
    const limitador = new LimitadorMemoria(() => ahora);
    for (let i = 0; i < 3; i++)
      expect((await limitador.consumir('x', 3, 60)).permitido).toBe(true);
    expect(await limitador.consumir('x', 3, 60)).toEqual({
      permitido: false,
      reintentarEnSeg: 60,
    });
    expect((await limitador.consumir('otra', 3, 60)).permitido).toBe(true);

    ahora = 45_000;
    expect((await limitador.consumir('x', 3, 60)).reintentarEnSeg).toBe(15);
    ahora = 60_000;
    expect((await limitador.consumir('x', 3, 60)).permitido).toBe(true);
  });
});

/** Un cliente Redis falso: responde lo que se le diga, o falla. */
function redisFalso(
  respuesta: () => Promise<unknown[]>,
): ClienteRedis & { comandos: string[][] } {
  const comandos: string[][] = [];
  const pipeline = {
    incr: (llave: string) => (comandos.push(['incr', llave]), pipeline),
    expire: (llave: string, seg: number, opcion: string) => (
      comandos.push(['expire', llave, String(seg), opcion]),
      pipeline
    ),
    ttl: (llave: string) => (comandos.push(['ttl', llave]), pipeline),
    exec: respuesta,
  };
  return { comandos, pipeline: () => pipeline } as unknown as ClienteRedis & {
    comandos: string[][];
  };
}

describe('LimitadorRedis', () => {
  it('INCR + EXPIRE NX + TTL en un solo viaje', async () => {
    const redis = redisFalso(async () => [6, 0, 42]);
    const resultado = await new LimitadorRedis(redis).consumir(
      'login:ip:1.2.3.4',
      5,
      60,
    );

    expect(resultado).toEqual({ permitido: false, reintentarEnSeg: 42 });
    expect(redis.comandos).toEqual([
      ['incr', 'limite:login:ip:1.2.3.4'],
      ['expire', 'limite:login:ip:1.2.3.4', '60', 'NX'],
      ['ttl', 'limite:login:ip:1.2.3.4'],
    ]);
  });

  it('si Redis falla, deja pasar (o usa el respaldo en memoria si se pide)', async () => {
    const limitador = new LimitadorRedis(
      redisFalso(() => Promise.reject(new Error('timeout'))),
    );
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    for (let i = 0; i < 10; i++)
      expect((await limitador.consumir('v1', 1, 60)).permitido).toBe(true);

    expect(
      (await limitador.consumir('login', 5, 60, { respaldoEnMemoria: 2 }))
        .permitido,
    ).toBe(true);
    expect(
      (await limitador.consumir('login', 5, 60, { respaldoEnMemoria: 2 }))
        .permitido,
    ).toBe(true);
    expect(
      (await limitador.consumir('login', 5, 60, { respaldoEnMemoria: 2 }))
        .permitido,
    ).toBe(false);
  });
});
