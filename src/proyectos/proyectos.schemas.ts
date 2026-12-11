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

export const esquemaCrearProyecto = z
  .strictObject({
    ...camposEditables,
    slug: z
      .string()
      .min(3)
      .max(40)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'solo minúsculas, números y guiones (ej. wanastreet)',
      )
      .meta({
        description:
          'Único; minúsculas, números y guiones. No se puede cambiar.',
      }),
    correoRemitente: camposEditables.correoRemitente.optional(),
    correoNombreRemitente: camposEditables.correoNombreRemitente.optional(),
    correoResponderA: camposEditables.correoResponderA.optional(),
    limitePorMinuto: camposEditables.limitePorMinuto.optional(),
  })
  // Swagger rellena el cuadro con este ejemplo: solo lo obligatorio, para que se pueda enviar tal cual.
  .meta({ example: { nombre: 'WanaStreet', slug: 'wanastreet' } });
export type CrearProyecto = z.infer<typeof esquemaCrearProyecto>;

// El slug no se cambia: los proyectos lo usan para identificarse.
export const esquemaEditarProyecto = z
  .strictObject({
    ...camposEditables,
    activo: z
      .boolean()
      .meta({ description: 'true para reactivar un proyecto desactivado' }),
  })
  .partial()
  .refine(
    (datos) => Object.keys(datos).length > 0,
    'manda al menos un campo para cambiar',
  )
  .meta({ example: { nombre: 'WanaStreet' } });
export type EditarProyecto = z.infer<typeof esquemaEditarProyecto>;

export const esquemaTelegram = z
  .strictObject({
    token: z
      .string()
      .trim()
      .regex(
        /^\d{5,}:[A-Za-z0-9_-]{30,}$/,
        'no tiene la forma de un token de BotFather',
      )
      .meta({
        description:
          'Token que da BotFather. Se guarda cifrado y nunca se devuelve.',
      }),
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
  })
  // El token del ejemplo no pasa la validación a propósito: hay que pegar el real.
  .meta({
    example: {
      token: '123456789:PEGA_AQUI_EL_TOKEN',
      botUsuario: 'WanaStreetAvisosBot',
    },
  });
export type DatosTelegram = z.infer<typeof esquemaTelegram>;

export const esquemaCrearClave = z
  .strictObject({
    nombre: z.string().trim().min(1, 'es obligatorio').max(100),
    permisos: z
      .array(z.enum(PERMISOS))
      .min(1, 'da al menos un permiso')
      .refine(
        (lista) => new Set(lista).size === lista.length,
        'hay permisos repetidos',
      ),
  })
  .meta({ example: { nombre: 'tienda', permisos: ['notificaciones:enviar'] } });
export type CrearClave = z.infer<typeof esquemaCrearClave>;
