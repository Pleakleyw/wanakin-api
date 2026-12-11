import { z } from 'zod';

export const esquemaLogin = z
  .object({
    email: z
      .string({ error: 'es obligatorio' })
      .trim()
      .email('debe ser un correo válido')
      .max(254),
    // Sin reglas de fuerza aquí: esas se aplican al crear la contraseña, no al entrar.
    // Tope bajo: cada intento cuesta un hash scrypt (~128 MiB); nadie necesita más de 256.
    password: z
      .string({ error: 'es obligatoria' })
      .min(1, 'es obligatoria')
      .max(256),
  })
  .meta({
    example: { email: 'tu-correo@ejemplo.com', password: 'tu-contraseña' },
  });
export type DatosLogin = z.infer<typeof esquemaLogin>;
