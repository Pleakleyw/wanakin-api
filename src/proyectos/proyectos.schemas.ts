import { z } from 'zod';

/** Los permisos que puede tener una API key (DISENO §3). */
export const PERMISOS = [
  'notificaciones:enviar',
  'notificaciones:leer',
  'contactos:leer',
  'contactos:escribir',
  'plantillas:leer',
  'plantillas:escribir',
] as const;
export type Permiso = (typeof PERMISOS)[number];

/** Máximo de API keys activas (sin revocar) por proyecto. */
export const MAX_CLAVES_ACTIVAS = 20;

const correo = z
  .string()
  .trim()
  .pipe(z.email('debe ser un correo válido').max(254));
const camposEditables = {
  nombre: z.string().trim().min(1, 'es obligatorio').max(100),
  // null borra el valor.
  correoRemitente: correo.nullable(),
  correoNombreRemitente: z.string().trim().min(1).max(100).nullable(),
  correoResponderA: correo.nullable(),
  limitePorMinuto: z.number().int().min(1).max(600),
};

export const esquemaCrearProyecto = z.strictObject({
  ...camposEditables,
  slug: z
    .string()
    .min(3)
    .max(40)
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      'solo minúsculas, números y guiones (ej. wanastreet)',
    ),
  correoRemitente: camposEditables.correoRemitente.optional(),
  correoNombreRemitente: camposEditables.correoNombreRemitente.optional(),
  correoResponderA: camposEditables.correoResponderA.optional(),
  limitePorMinuto: camposEditables.limitePorMinuto.optional(),
});
export type CrearProyecto = z.infer<typeof esquemaCrearProyecto>;

// El slug no se cambia: los proyectos lo usan para identificarse.
export const esquemaEditarProyecto = z
  .strictObject({ ...camposEditables, activo: z.boolean() })
  .partial()
  .refine(
    (datos) => Object.keys(datos).length > 0,
    'manda al menos un campo para cambiar',
  );
export type EditarProyecto = z.infer<typeof esquemaEditarProyecto>;

export const esquemaTelegram = z.strictObject({
  token: z
    .string()
    .trim()
    .regex(
      /^\d{5,}:[A-Za-z0-9_-]{30,}$/,
      'no tiene la forma de un token de BotFather',
    ),
  botUsuario: z
    .string()
    .trim()
    .transform((valor) => valor.replace(/^@/, ''))
    .pipe(
      z
        .string()
        .regex(
          /^[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]$/,
          'debe ser el usuario del bot (termina en "bot")',
        ),
    ),
});
export type DatosTelegram = z.infer<typeof esquemaTelegram>;

export const esquemaCrearClave = z.strictObject({
  nombre: z.string().trim().min(1, 'es obligatorio').max(100),
  permisos: z
    .array(z.enum(PERMISOS))
    .min(1, 'da al menos un permiso')
    .refine(
      (lista) => new Set(lista).size === lista.length,
      'hay permisos repetidos',
    ),
});
export type CrearClave = z.infer<typeof esquemaCrearClave>;
