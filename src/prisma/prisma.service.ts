import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Cliente de base de datos de toda la app.
 *
 * Usa un pool de `pg` para que funcione igual con PostgreSQL local y con Neon.
 * En Vercel, `attachDatabasePool` libera las conexiones libres antes de que la
 * función se suspenda (fuera de Vercel no hace nada).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(config: ConfigService) {
    const pool = new Pool({
      connectionString: config.get<string>('DATABASE_URL'),
      // Pocas conexiones por instancia: en serverless puede haber muchas instancias a la vez.
      max: 3,
      // Neon gratis "duerme" la base y tarda unos segundos en despertar.
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
    });
    super({ adapter: new PrismaPg(pool) });
    this.pool = pool;
    attachDatabasePool(pool);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
