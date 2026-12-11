import { ErrorApi } from '../comun/error-api.js';

export const CANALES = ['telegram', 'correo'] as const;
export type Canal = (typeof CANALES)[number];

/** Valores que se pueden poner en una plantilla. */
export type Variables = Record<string, string | number | boolean>;

/** Los textos de una plantilla (lo que guarda la base). */
export interface TextosPlantilla {
  clave: string;
  telegramTexto: string | null;
  correoAsunto: string | null;
  correoHtml: string | null;
}

export interface Armado {
  telegram?: { texto: string };
  correo?: { asunto: string; html: string };
}

/** Telegram no acepta mensajes más largos. */
export const MAX_TELEGRAM = 4096;
export const NOMBRE_VARIABLE = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
// {nombre}. Lo que no calce (llaves de CSS, "{ x }") se deja como texto.
const VARIABLE = /\{([A-Za-z_][A-Za-z0-9_]{0,39})\}/g;
// Estas variables van en botones y enlaces: tienen que ser https.
const ES_ENLACE = /^(enlace|url)/i;
// eslint-disable-next-line no-control-regex -- se buscan caracteres de control a propósito
const CONTROL = /[\x00-\x1f\x7f]/g;

/** Las variables que usa un texto, sin repetir y en orden de aparición. */
export function variablesDe(...textos: (string | null)[]): string[] {
  const nombres = new Set<string>();
  for (const texto of textos)
    for (const [, nombre] of (texto ?? '').matchAll(VARIABLE))
      nombres.add(nombre);
  return [...nombres];
}

/** Los canales que tiene una plantilla. */
export function canalesDe(plantilla: Omit<TextosPlantilla, 'clave'>): Canal[] {
  const canales: Canal[] = [];
  if (plantilla.telegramTexto !== null) canales.push('telegram');
  if (plantilla.correoAsunto !== null && plantilla.correoHtml !== null)
    canales.push('correo');
  return canales;
}

/**
 * Escape para HTML (correo) y para el HTML de Telegram. La comilla simple va como &#39;:
 * Telegram solo entiende &lt; &gt; &amp; &quot; y las entidades numéricas.
 */
export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Arma los mensajes de los canales pedidos. Antes de armar nada revisa que la plantilla tenga
 * esos canales, que no falte ninguna variable y que los enlaces sean https; si algo falla, 422.
 */
export function armar(
  plantilla: TextosPlantilla,
  canales: readonly Canal[],
  variables: Variables,
): Armado {
  const tiene = canalesDe(plantilla);
  const sinCanal = canales.filter((canal) => !tiene.includes(canal));
  if (sinCanal.length > 0)
    throw new ErrorApi(
      422,
      'PLANTILLA_SIN_CANAL',
      `La plantilla '${plantilla.clave}' no tiene versión para: ${sinCanal.join(', ')}`,
      { canales: sinCanal },
    );

  const pedirTelegram = canales.includes('telegram');
  const pedirCorreo = canales.includes('correo');
  const usadas = variablesDe(
    pedirTelegram ? plantilla.telegramTexto : null,
    pedirCorreo ? plantilla.correoAsunto : null,
    pedirCorreo ? plantilla.correoHtml : null,
  );

  const faltantes = usadas.filter(
    (nombre) => !Object.hasOwn(variables, nombre),
  );
  if (faltantes.length > 0)
    throw new ErrorApi(
      422,
      'VARIABLE_FALTANTE',
      `${faltantes.length === 1 ? 'Falta la variable' : 'Faltan las variables'} ${faltantes
        .map((nombre) => `'${nombre}'`)
        .join(', ')} de la plantilla '${plantilla.clave}'`,
      { faltantes },
    );

  const valores = new Map<string, string>();
  for (const nombre of usadas) {
    const valor = variables[nombre];
    if (ES_ENLACE.test(nombre)) revisarEnlace(nombre, valor);
    else if (typeof valor === 'number' && !Number.isFinite(valor))
      throw new ErrorApi(
        400,
        'DATOS_INVALIDOS',
        `La variable '${nombre}' no es un número válido`,
      );
    valores.set(nombre, String(valor));
  }

  // Una sola pasada: si un valor trae "{otra}", queda como texto y no se vuelve a reemplazar.
  const poner = (texto: string, transformar: (valor: string) => string) =>
    texto.replace(VARIABLE, (_, nombre: string) =>
      transformar(valores.get(nombre) ?? ''),
    );

  const armado: Armado = {};
  if (pedirTelegram) {
    const texto = poner(plantilla.telegramTexto ?? '', escaparHtml);
    if (texto.length > MAX_TELEGRAM)
      throw new ErrorApi(
        422,
        'MENSAJE_DEMASIADO_LARGO',
        `El mensaje de Telegram armado tiene ${texto.length} caracteres; el máximo es ${MAX_TELEGRAM}`,
        { largo: texto.length, maximo: MAX_TELEGRAM },
      );
    armado.telegram = { texto };
  }
  if (pedirCorreo) {
    const asunto = poner(plantilla.correoAsunto ?? '', (valor) =>
      valor.replace(CONTROL, ' ').trim(),
    ).trim();
    if (!asunto)
      throw new ErrorApi(
        422,
        'VARIABLE_FALTANTE',
        `El asunto del correo de la plantilla '${plantilla.clave}' quedó vacío`,
        { faltantes: variablesDe(plantilla.correoAsunto) },
      );
    armado.correo = {
      // El asunto es texto plano: sin escape, pero sin saltos de línea ni caracteres de control.
      asunto,
      html: poner(plantilla.correoHtml ?? '', escaparHtml),
    };
  }
  return armado;
}

function revisarEnlace(nombre: string, valor: unknown): void {
  const invalido = (motivo: string) =>
    new ErrorApi(
      422,
      'ENLACE_INVALIDO',
      `La variable '${nombre}' debe ser un enlace https:// (${motivo})`,
      { variable: nombre },
    );
  if (typeof valor !== 'string') throw invalido('no es texto');
  // new URL recorta espacios en silencio, pero el valor crudo iría tal cual al mensaje.
  // eslint-disable-next-line no-control-regex -- se buscan caracteres de control a propósito
  if (/[\s\x00-\x1f\x7f]/.test(valor))
    throw invalido('tiene espacios o saltos de línea');
  // new URL acepta "https:wanastreet.pe", pero en un correo ese enlace no funciona.
  if (!/^https:\/\//i.test(valor)) throw invalido('debe empezar con https://');
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw invalido('no es una dirección válida');
  }
  if (url.protocol !== 'https:') throw invalido('debe empezar con https://');
  // https://wanastreet.pe@sitio-falso.com parece de la tienda pero lleva a otro lado.
  if (url.username || url.password)
    throw invalido('no puede llevar usuario ni contraseña');
}
