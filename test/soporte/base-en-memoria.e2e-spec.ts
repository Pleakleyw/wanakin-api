import { crearBaseEnMemoria } from './base-en-memoria.js';

describe('base en memoria (PGlite)', () => {
  it(
    'aplica las migraciones y respeta los CHECK de la base',
    { timeout: 60_000 },
    async () => {
      const { prisma, cerrar } = await crearBaseEnMemoria();
      try {
        const p = await prisma.proyecto.create({
          data: { nombre: 'Prueba', slug: 'prueba' },
        });
        expect(p.activo).toBe(true);
        await expect(
          prisma.usuario.create({
            data: { email: 'MAYUS@x.com', nombre: 'x', passwordHash: 'x' },
          }),
        ).rejects.toThrow();
      } finally {
        await cerrar();
      }
    },
  );
});
