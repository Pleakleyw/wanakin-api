import { z } from 'zod';
import { CANALES, MAX_TELEGRAM, NOMBRE_VARIABLE } from './armado.js';

const MAX_HTML_BYTES = 100 * 1024;

const clave = z
  .string()
  .trim()
  .min(1, 'es obligatoria')
  .max(60)
  .regex(
    /^[a-z0-9]+(_[a-z0-9]+)*$/,
    'solo minúsculas, números y guiones bajos (ej. orden_por_revisar)',
  )
  .meta({
    description:
      'Única dentro del proyecto; se usa al enviar. No se puede cambiar.',
  });
const noVacio = (valor: string) => valor.trim().length > 0;
const telegramTexto = z
  .string()
  .max(MAX_TELEGRAM)
  .refine(noVacio, 'no puede estar vacío')
  .meta({
    description:
      'HTML de Telegram (<b>, <i>, <a href="...">). Variables con {nombre}; sus valores se escapan.',
  });
const correoAsunto = z
  .string()
  .trim()
  .min(1, 'no puede estar vacío')
  .max(200)
  .refine(
    // eslint-disable-next-line no-control-regex -- se buscan caracteres de control a propósito
    (valor) => !/[\x00-\x1f\x7f]/.test(valor),
    'no puede tener saltos de línea',
  );
const correoHtml = z
  .string()
  .refine(noVacio, 'no puede estar vacío')
  .refine(
    (valor) => Buffer.byteLength(valor, 'utf8') <= MAX_HTML_BYTES,
    'pasa de 100 KB',
  )
  .meta({
    description:
      'HTML del correo. Pon las variables de atributos entre comillas (href="{enlace}"); las que van en enlaces deben llamarse enlace... o url... (se exige https).',
  });

export interface Problema {
  campo: string;
  motivo: string;
}

/** Problemas de canales de una plantilla ya completa (al crear, o tras mezclar un PATCH). */
export function problemasDeCanales(plantilla: {
  telegramTexto: string | null;
  correoAsunto: string | null;
  correoHtml: string | null;
}): Problema[] {
  const problemas: Problema[] = [];
  if ((plantilla.correoAsunto === null) !== (plantilla.correoHtml === null))
    problemas.push({
      campo: plantilla.correoAsunto === null ? 'correoAsunto' : 'correoHtml',
      motivo: 'el asunto y el cuerpo del correo van juntos',
    });
  if (
    plantilla.telegramTexto === null &&
    (plantilla.correoAsunto === null || plantilla.correoHtml === null)
  )
    problemas.push({
      campo: 'telegramTexto',
      motivo:
        'la plantilla necesita al menos un canal (Telegram, o correo con asunto y cuerpo)',
    });
  return problemas;
}

export const esquemaCrearPlantilla = z
  .strictObject({
    clave,
    telegramTexto: telegramTexto.optional(),
    correoAsunto: correoAsunto.optional(),
    correoHtml: correoHtml.optional(),
  })
  .superRefine((datos, contexto) => {
    for (const { campo, motivo } of problemasDeCanales({
      telegramTexto: datos.telegramTexto ?? null,
      correoAsunto: datos.correoAsunto ?? null,
      correoHtml: datos.correoHtml ?? null,
    }))
      contexto.addIssue({ code: 'custom', message: motivo, path: [campo] });
  })
  .meta({
    example: {
      clave: 'orden_por_revisar',
      telegramTexto:
        '🛒 Orden #{orden} pagada: {producto} talla {talla}, S/ {monto}. Revísala: {enlace}',
      correoAsunto: 'Orden #{orden} pendiente de aprobación',
      correoHtml:
        '<h2>Orden #{orden}</h2><p>{producto}, talla {talla}, S/ {monto}</p><p><a href="{enlace}">Revisar la orden</a></p>',
    },
  });
export type CrearPlantilla = z.infer<typeof esquemaCrearPlantilla>;

// null quita un canal; las reglas de canales se revisan sobre el resultado final.
export const esquemaEditarPlantilla = z
  .strictObject({
    telegramTexto: telegramTexto.nullable(),
    correoAsunto: correoAsunto.nullable(),
    correoHtml: correoHtml.nullable(),
  })
  .partial()
  .refine(
    (datos) => Object.keys(datos).length > 0,
    'manda al menos un campo para cambiar',
  )
  .meta({
    example: { telegramTexto: 'Orden #{orden} lista para revisar: {enlace}' },
  });
export type EditarPlantilla = z.infer<typeof esquemaEditarPlantilla>;

export const esquemaVariables = z
  .record(
    z.string().regex(NOMBRE_VARIABLE, 'nombre de variable inválido'),
    z.union([z.string().max(10_000), z.number(), z.boolean()]),
  )
  .refine(
    (variables) => Object.keys(variables).length <= 100,
    'máximo 100 variables',
  );

export const esquemaVistaPrevia = z
  .strictObject({
    variables: esquemaVariables.default({}),
    // Sin canales: arma todos los que tenga la plantilla.
    canales: z
      .array(z.enum(CANALES))
      .min(1)
      .max(CANALES.length)
      .transform((lista) => [...new Set(lista)])
      .optional(),
  })
  .meta({
    example: {
      variables: {
        orden: 1042,
        producto: 'Off-White Dunk Low',
        talla: '42',
        monto: '1250.00',
        enlace: 'https://wanastreet.pe/admin/ordenes/1042',
      },
    },
  });
export type VistaPrevia = z.infer<typeof esquemaVistaPrevia>;
