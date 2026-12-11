import { z } from 'zod';

const alias = z
  .string()
  .trim()
  .min(1, 'es obligatorio')
  .max(60)
  .regex(
    /^[a-z0-9]+([-_][a-z0-9]+)*$/,
    'solo minúsculas, números, guiones y guiones bajos (ej. trabajador-7)',
  )
  .meta({
    description:
      'Único dentro del proyecto; es el destino en los envíos. No se puede cambiar.',
  });
const nombre = z.string().trim().min(1, 'es obligatorio').max(100);
// En minúsculas, para que el mismo correo no quede escrito de dos formas.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('debe ser un correo válido').max(254));

export const esquemaCrearContacto = z
  .strictObject({
    alias,
    nombre,
    email: email.nullable().optional(),
  })
  .meta({
    example: {
      alias: 'admin',
      nombre: 'Administrador',
      email: 'admin@wanastreet.pe',
    },
  });
export type CrearContacto = z.infer<typeof esquemaCrearContacto>;

// null en email lo borra.
export const esquemaEditarContacto = z
  .strictObject({ nombre, email: email.nullable() })
  .partial()
  .refine(
    (datos) => Object.keys(datos).length > 0,
    'manda al menos un campo para cambiar',
  )
  .meta({ example: { nombre: 'Administrador de la tienda' } });
export type EditarContacto = z.infer<typeof esquemaEditarContacto>;
