import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { z } from 'zod';
import { PrismaModule } from './prisma/prisma.module.js';
import { RaizController } from './raiz.controller.js';
import { SaludModule } from './salud/salud.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Si falta una variable obligatoria, la app no arranca (en vez de fallar en la primera petición).
      validationSchema: z.object({
        NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
        PORT: z.coerce.number().int().positive().default(3000),
        DATABASE_URL: z
          .string({ error: 'Falta DATABASE_URL (conexión a PostgreSQL)' })
          .regex(/^postgres(ql)?:\/\/.+/, 'DATABASE_URL debe empezar con postgresql://'),
      }),
    }),
    PrismaModule,
    SaludModule,
  ],
  controllers: [RaizController],
})
export class AppModule {}
