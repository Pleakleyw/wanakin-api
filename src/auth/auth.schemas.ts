import { z } from 'zod';

export const esquemaLogin = z.object({
  email: z.string().trim().email('debe ser un correo válido').max(254),
  // Sin reglas de fuerza aquí: esas se aplican al crear la contraseña, no al entrar.
  // Tope bajo: cada intento cuesta un hash scrypt (~128 MiB); nadie necesita más de 256.
  password: z.string().min(1, 'es obligatoria').max(256),
});
export type DatosLogin = z.infer<typeof esquemaLogin>;
