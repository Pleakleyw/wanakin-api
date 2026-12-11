/**
 * Crea el usuario ADMIN del panel (fase 1: hay uno solo).
 *
 *   npm run admin:crear                      crea el admin si no existe
 *   npm run admin:crear -- --cambiar-password  le pone la contraseña del .env al admin existente
 *
 * Lee ADMIN_EMAIL, ADMIN_NOMBRE y ADMIN_PASSWORD del .env. La contraseña la escribe el dueño
 * en el .env y conviene borrarla de ahí después: en la base solo queda su hash (scrypt).
 */
import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { normalizarEmail } from '../auth/credenciales.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const esquema = z.object({
  DATABASE_URL: z
    .string({ error: 'Falta DATABASE_URL en el .env' })
    .regex(
      /^postgres(ql)?:\/\/.+/,
      'DATABASE_URL debe empezar con postgresql://',
    ),
  ADMIN_EMAIL: z
    .string({ error: 'Falta ADMIN_EMAIL en el .env' })
    .trim()
    .email('ADMIN_EMAIL debe ser un correo válido'),
  ADMIN_NOMBRE: z
    .string({ error: 'Falta ADMIN_NOMBRE en el .env' })
    .trim()
    .min(1, 'Falta ADMIN_NOMBRE')
    .max(100),
  ADMIN_PASSWORD: z
    .string({ error: 'Falta ADMIN_PASSWORD en el .env' })
    .min(12, 'ADMIN_PASSWORD debe tener al menos 12 caracteres')
    .refine(
      (valor) => valor.trim().length >= 12,
      'ADMIN_PASSWORD no puede ser solo espacios',
    )
    .max(256, 'ADMIN_PASSWORD puede tener hasta 256 caracteres'),
});

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { 'cambiar-password': { type: 'boolean', default: false } },
  });
  const datos = esquema.safeParse(process.env);
  if (!datos.success) {
    // Solo los mensajes: nunca se imprime el valor de la contraseña.
    for (const problema of datos.error.issues)
      console.error(`✗ ${problema.message}`);
    process.exitCode = 1;
    return;
  }

  const email = normalizarEmail(datos.data.ADMIN_EMAIL);
  const prisma = new PrismaService(new ConfigService());
  try {
    const existente = await prisma.usuario.findUnique({
      where: { email },
      select: { id: true, activo: true },
    });
    const hash = await new PasswordHasher().hash(datos.data.ADMIN_PASSWORD);

    if (!existente) {
      await prisma.usuario.create({
        data: {
          email,
          nombre: datos.data.ADMIN_NOMBRE,
          passwordHash: hash,
          rol: 'ADMIN',
        },
      });
      console.log(`✓ Admin creado: ${email}`);
    } else if (values['cambiar-password']) {
      await prisma.usuario.update({
        where: { email },
        data: { passwordHash: hash },
      });
      console.log(`✓ Contraseña actualizada para ${email}`);
      if (!existente.activo)
        console.log(
          '  Ojo: este admin está desactivado; no podrá entrar hasta reactivarlo.',
        );
    } else {
      console.log(
        `• El admin ${email} ya existe; no se cambió nada (usa --cambiar-password para cambiarla).`,
      );
    }
    console.log('  Ahora borra la línea ADMIN_PASSWORD del .env.');
  } finally {
    await prisma.onModuleDestroy();
  }
}

main().catch((error: unknown) => {
  console.error(
    '✗ No se pudo crear el admin:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
