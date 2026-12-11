import { ErrorApi } from '../comun/error-api.js';
import {
  armar,
  canalesDe,
  escaparHtml,
  MAX_TELEGRAM,
  type TextosPlantilla,
  variablesDe,
} from './armado.js';

const plantilla: TextosPlantilla = {
  clave: 'orden_por_revisar',
  telegramTexto: '<b>Orden #{orden}</b>: {producto}. Revísala: {enlace}',
  correoAsunto: 'Orden #{orden}: {producto}',
  correoHtml:
    '<style>p { color: #111; }</style><p>{producto}</p><a href="{enlace}">Revisar</a>',
};
const variables = {
  orden: 1042,
  producto: 'Off-White Dunk Low',
  enlace: 'https://wanastreet.pe/admin/ordenes/1042',
};

/** El ErrorApi que lanza la función, para revisar su código y detalles. */
function errorDe(llamada: () => unknown): ErrorApi {
  try {
    llamada();
  } catch (error) {
    if (error instanceof ErrorApi) return error;
    throw error;
  }
  throw new Error('no lanzó error');
}
const cuerpo = (error: ErrorApi) =>
  error.getResponse() as {
    codigo: string;
    mensaje: string;
    detalles?: Record<string, unknown>;
  };

describe('armado de plantillas', () => {
  it('arma Telegram y correo con los valores puestos', () => {
    expect(armar(plantilla, ['telegram', 'correo'], variables)).toEqual({
      telegram: {
        texto:
          '<b>Orden #1042</b>: Off-White Dunk Low. Revísala: https://wanastreet.pe/admin/ordenes/1042',
      },
      correo: {
        asunto: 'Orden #1042: Off-White Dunk Low',
        html: '<style>p { color: #111; }</style><p>Off-White Dunk Low</p><a href="https://wanastreet.pe/admin/ordenes/1042">Revisar</a>',
      },
    });
  });

  it('escapa los valores: un producto con HTML o comillas se ve tal cual y no rompe nada', () => {
    const armado = armar(plantilla, ['telegram', 'correo'], {
      ...variables,
      producto: `<b>Dunk</b> "SB" & 'Low'`,
    });
    const esperado =
      '&lt;b&gt;Dunk&lt;/b&gt; &quot;SB&quot; &amp; &#39;Low&#39;';
    expect(armado.telegram?.texto).toContain(esperado);
    expect(armado.correo?.html).toContain(`<p>${esperado}</p>`);
    // El asunto es texto plano: sin escape.
    expect(armado.correo?.asunto).toBe(`Orden #1042: <b>Dunk</b> "SB" & 'Low'`);
  });

  it('una sola pasada: un valor con {otra} no mete otra variable', () => {
    const armado = armar(plantilla, ['telegram'], {
      ...variables,
      producto: '{enlace}',
    });
    expect(armado.telegram?.texto).toContain(': {enlace}. Revísala: https://');
  });

  it('el asunto no deja pasar saltos de línea de los valores', () => {
    const armado = armar(plantilla, ['correo'], {
      ...variables,
      producto: 'Dunk\r\nBcc: alguien@ejemplo.com',
    });
    expect(armado.correo?.asunto).toBe(
      'Orden #1042: Dunk  Bcc: alguien@ejemplo.com',
    );
  });

  it('422 VARIABLE_FALTANTE con todas las que faltan, solo de los canales pedidos', () => {
    const error = errorDe(() =>
      armar(plantilla, ['telegram', 'correo'], { orden: 1 }),
    );
    expect(error.getStatus()).toBe(422);
    expect(cuerpo(error)).toMatchObject({
      codigo: 'VARIABLE_FALTANTE',
      detalles: { faltantes: ['producto', 'enlace'] },
    });
    // Si solo se pide un canal que no usa {enlace}, no hace falta.
    const soloAsunto = {
      ...plantilla,
      telegramTexto: null,
      correoHtml: '<p>{producto}</p>',
    };
    expect(
      armar(soloAsunto, ['correo'], { orden: 1, producto: 'x' }).correo?.html,
    ).toBe('<p>x</p>');
  });

  it('422 si el asunto armado queda vacío', () => {
    const soloVariable = { ...plantilla, correoAsunto: '{titulo}' };
    expect(
      cuerpo(
        errorDe(() =>
          armar(soloVariable, ['correo'], { ...variables, titulo: '\r\n ' }),
        ),
      ).codigo,
    ).toBe('VARIABLE_FALTANTE');
  });

  it('las variables que sobran se ignoran', () => {
    expect(() =>
      armar(plantilla, ['telegram'], { ...variables, sobra: 'x' }),
    ).not.toThrow();
  });

  it.each([
    ['javascript:alert(1)', 'debe empezar con https://'],
    ['JAVASCRIPT:alert(1)', 'debe empezar con https://'],
    [' javascript:alert(1)', 'espacios'],
    ['data:text/html,<script>alert(1)</script>', 'debe empezar con https://'],
    ['http://wanastreet.pe', 'debe empezar con https://'],
    ['https:wanastreet.pe', 'debe empezar con https://'],
    ['https://wanastreet.pe@sitio-falso.com', 'usuario ni contraseña'],
    ['https://wanastreet.pe/a b', 'espacios'],
    ['wanastreet.pe/orden', 'debe empezar con https://'],
    ['https://', 'no es una dirección válida'],
  ])('422 ENLACE_INVALIDO con %s', (enlace, motivo) => {
    const error = errorDe(() =>
      armar(plantilla, ['correo'], { ...variables, enlace }),
    );
    expect(cuerpo(error)).toMatchObject({
      codigo: 'ENLACE_INVALIDO',
      detalles: { variable: 'enlace' },
    });
    expect(cuerpo(error).mensaje).toContain(motivo);
  });

  it('url... y enlace... en cualquier mayúscula se revisan; un número no es enlace', () => {
    const conUrl = { ...plantilla, correoHtml: '<img src="{URLFoto}">' };
    expect(
      cuerpo(
        errorDe(() =>
          armar(conUrl, ['correo'], {
            ...variables,
            URLFoto: 'http://x.pe/a.png',
          }),
        ),
      ).codigo,
    ).toBe('ENLACE_INVALIDO');
    expect(
      cuerpo(
        errorDe(() =>
          armar(plantilla, ['correo'], { ...variables, enlace: 42 }),
        ),
      ).codigo,
    ).toBe('ENLACE_INVALIDO');
  });

  it('422 PLANTILLA_SIN_CANAL si se pide un canal que no tiene', () => {
    const soloTelegram = { ...plantilla, correoAsunto: null, correoHtml: null };
    expect(
      cuerpo(errorDe(() => armar(soloTelegram, ['correo'], variables))),
    ).toMatchObject({
      codigo: 'PLANTILLA_SIN_CANAL',
      detalles: { canales: ['correo'] },
    });
  });

  it(`422 MENSAJE_DEMASIADO_LARGO si Telegram pasa de ${MAX_TELEGRAM}`, () => {
    const error = errorDe(() =>
      armar(plantilla, ['telegram'], {
        ...variables,
        producto: 'x'.repeat(MAX_TELEGRAM),
      }),
    );
    expect(cuerpo(error).codigo).toBe('MENSAJE_DEMASIADO_LARGO');
  });

  it('números y booleanos se ponen como texto', () => {
    const simple = { ...plantilla, telegramTexto: '{orden} {pagado}' };
    expect(
      armar(simple, ['telegram'], { orden: 7.5, pagado: true }).telegram?.texto,
    ).toBe('7.5 true');
  });

  it('variablesDe, canalesDe y escaparHtml', () => {
    expect(variablesDe('{a} {b} {a}', null, 'x { c } {d}')).toEqual([
      'a',
      'b',
      'd',
    ]);
    expect(
      canalesDe({ telegramTexto: 't', correoAsunto: null, correoHtml: null }),
    ).toEqual(['telegram']);
    expect(escaparHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
