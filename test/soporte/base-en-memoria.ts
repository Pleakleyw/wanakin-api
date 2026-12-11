import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const CARPETA_MIGRACIONES = join(
  import.meta.dirname,
  '../../prisma/migrations',
);

/**
 * PostgreSQL de verdad, en memoria (PGlite), con todas las migraciones aplicadas.
 * Sirve para probar las consultas de los repositorios sin Docker ni Neon.
 */
export async function crearBaseEnMemoria(): Promise<{
  prisma: PrismaClient;
  cerrar: () => Promise<void>;
}> {
  const pglite = new PGlite();
  const migraciones = readdirSync(CARPETA_MIGRACIONES, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory())
    .map((entrada) => entrada.name)
    .sort();
  for (const migracion of migraciones) {
    await pglite.exec(
      readFileSync(
        join(CARPETA_MIGRACIONES, migracion, 'migration.sql'),
        'utf8',
      ),
    );
  }
  const prisma = new PrismaClient({ adapter: new PrismaPGlite(pglite) });
  return {
    prisma,
    cerrar: async () => {
      await prisma.$disconnect();
      await pglite.close();
    },
  };
}
