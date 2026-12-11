import { AuthenticationModule } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { AuthModule } from './auth/auth.module.js';
import { FORMATO_CLAVE } from './comun/cifrado.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProyectosModule } from './proyectos/proyectos.module.js';
import { RaizController } from './raiz.controller.js';
import { SaludModule } from './salud/salud.module.js';

/** Variables de entorno: si falta una obligatoria, la app no arranca (en vez de fallar en la primera petición). */
export const esquemaEntorno = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z
    .string({ error: 'Falta DATABASE_URL (conexión a PostgreSQL)' })
    .regex(
      /^postgres(ql)?:\/\/.+/,
      'DATABASE_URL debe empezar con postgresql://',
    ),
  JWT_SECRET: z
    .string({
      error: 'Falta JWT_SECRET (clave para firmar los tokens del panel)',
    })
    // HS256 exige al menos 32 bytes; se genera con: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
    .refine(
      (valor) => Buffer.byteLength(valor) >= 32,
      'JWT_SECRET debe tener al menos 32 bytes',
    ),
  CIFRADO_CLAVE: z
    .string({
      error: 'Falta CIFRADO_CLAVE (clave para cifrar los tokens de los bots)',
    })
    // 32 bytes en base64url; se genera con: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
    .regex(
      FORMATO_CLAVE,
      'CIFRADO_CLAVE debe ser de 32 bytes en base64url (43 caracteres)',
    ),
});

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: esquemaEntorno }),
    // Guard global: toda ruta pide credencial salvo las marcadas con @Public().
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: '8h',
          issuer: 'wanakin',
          audience: 'wanakin-panel',
        },
        // Fase 1: sin refresh tokens; al vencer el token, el admin vuelve a entrar.
        refreshToken: false,
      }),
    }),
    PrismaModule,
    SaludModule,
    AuthModule,
    ProyectosModule,
  ],
  controllers: [RaizController],
})
export class AppModule {}
