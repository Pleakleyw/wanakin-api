import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { configurarSwagger } from '../src/swagger.js';

describe('Wanakin (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = { $queryRaw: vi.fn(), onModuleDestroy: vi.fn() };

  beforeEach(async () => {
    prisma.$queryRaw.mockReset();
    // La base de datos se simula: estas pruebas no necesitan PostgreSQL.
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = modulo.createNestApplication();
    configurarSwagger(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /salud responde 200 con la base de datos conectada', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const respuesta = await request(app.getHttpServer()).get('/salud').expect(200);

    expect(respuesta.body).toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
  });

  it('GET /salud responde 503 si la base de datos no contesta', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connect ECONNREFUSED'));

    const respuesta = await request(app.getHttpServer()).get('/salud').expect(503);

    expect(respuesta.body).toMatchObject({ estado: 'error', baseDeDatos: 'sin conexión' });
  });

  it('GET /docs-json publica el documento OpenAPI con /salud', async () => {
    const respuesta = await request(app.getHttpServer()).get('/docs-json').expect(200);

    expect(respuesta.body.info.title).toBe('Wanakin API');
    expect(respuesta.body.paths).toHaveProperty('/salud');
  });

  it('GET / lleva a la documentación', async () => {
    await request(app.getHttpServer()).get('/').expect(302).expect('Location', '/docs');
  });

  it('GET /docs muestra la página de Swagger', async () => {
    const respuesta = await request(app.getHttpServer()).get('/docs').expect(200);

    expect(respuesta.text).toContain('swagger-ui-dist@5.35.0');
  });
});
