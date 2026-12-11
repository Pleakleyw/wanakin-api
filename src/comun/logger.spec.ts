import { conCorrelacion } from './correlacion.js';
import { crearLogger, limpiarTexto } from './logger.js';

/** Captura lo que el logger escribe de verdad en stdout/stderr (sin tocar métodos internos). */
function capturarSalida(fn: () => void): string {
  const lineas: string[] = [];
  const guardar = (texto: string | Uint8Array) => {
    lineas.push(String(texto));
    return true;
  };
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(guardar);
  const err = vi.spyOn(process.stderr, 'write').mockImplementation(guardar);
  try {
    fn();
  } finally {
    out.mockRestore();
    err.mockRestore();
  }
  return lineas.join('');
}

describe('LoggerWanakin', () => {
  it('enmascara secretos y datos personales a cualquier profundidad', () => {
    const logger = crearLogger({ json: true, flattenParams: true });

    const salida = capturarSalida(() =>
      logger.log('Proyecto creado', {
        proyecto: 'wanastreet',
        telegramBotToken: '123456:ABC-secreto-del-bot',
        contacto: { email: 'ana@correo.com', telegramChatId: 987654321 },
        cabeceras: {
          authorization: 'Bearer eyJ.token',
          'x-api-key': 'wk_live_clave',
        },
      }),
    );

    expect(salida).toContain('wanastreet');
    for (const secreto of [
      'ABC-secreto-del-bot',
      'ana@correo.com',
      '987654321',
      'eyJ.token',
      'wk_live_clave',
    ]) {
      expect(salida).not.toContain(secreto);
    }
  });

  it('agrega el correlationId de la petición en curso a cada línea JSON', () => {
    const logger = crearLogger({ json: true, flattenParams: true });

    const salida = capturarSalida(() =>
      conCorrelacion('orden-1042', () => logger.warn('Telegram lento')),
    );

    expect(JSON.parse(salida)).toMatchObject({
      message: 'Telegram lento',
      correlationId: 'orden-1042',
    });
  });

  it('limpiarTexto oculta secretos dentro de textos libres (mensajes y pilas de errores)', () => {
    const texto =
      'POST https://api.telegram.org/bot123456789:AAH-abcdefghijklmnopqrstuvwxyz012345/sendMessage falló; ' +
      'conexión postgresql://neondb_owner:npg_Clave123@ep-x.neon.tech/neondb; ' +
      'clave wk_a1b2c3d4e5f6 de ana.perez@correo.com';

    const limpio = limpiarTexto(texto);

    for (const secreto of [
      'AAH-abcdef',
      'npg_Clave123',
      'neondb_owner',
      'a1b2c3d4e5f6',
      'ana.perez@correo.com',
    ]) {
      expect(limpio).not.toContain(secreto);
    }
    expect(limpio).toContain('api.telegram.org/bot[OCULTO]/sendMessage');
    expect(limpio).toContain('postgresql://[OCULTO]@ep-x.neon.tech');
  });

  it('fuera de una petición no inventa un correlationId', () => {
    const logger = crearLogger({ json: true });

    const salida = capturarSalida(() => logger.log('Arrancando'));

    expect(JSON.parse(salida)).not.toHaveProperty('correlationId');
  });
});
