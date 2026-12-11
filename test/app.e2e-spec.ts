import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { correlationIdActual } from '../src/comun/correlacion.js';
import { configurarApp } from '../src/configurar-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const esquemaEco = z.object({ nombre: z.string().min(1), cantidad: z.number().int().positive() });

/** Rutas que existen solo en estas pruebas, para provocar cada tipo de error. */
@Controller('prueba')
class ControladorPrueba {
  @Get('falla')
  falla(): never {
    throw new Error('detalle interno que no debe salir: password=xyz');
  }

  @Post('eco')
  eco(@Body({ schema: esquemaEco }) cuerpo: z.infer<typeof esquemaEco>) {
    // Después de leer el cuerpo, el contexto de la petición sigue disponible.
    return { ...cuerpo, correlationId: correlationIdActual() };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('Wanakin (e2e)', () => {
  let app: NestExpressApplication;
  const prisma = { $queryRaw: vi.fn(), onModuleDestroy: vi.fn() };

  beforeEach(async () => {
    prisma.$queryRaw.mockReset();
    // La base de datos se simula: estas pruebas no necesitan PostgreSQL.
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ControladorPrueba],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    // Igual que main.ts: sin lector de cuerpo propio de Nest, y configurarApp completo.
    app = modulo.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: false });
    configurarApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('salud y documentación', () => {
    it('GET /salud responde 200 con la base de datos conectada', async () => {
      prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

      const respuesta = await http().get('/salud').expect(200);

      expect(respuesta.body).toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
    });

    it('GET /salud responde 503 con el formato de error si la base no contesta', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('connect ECONNREFUSED'));

      const respuesta = await http().get('/salud').expect(503);

      expect(respuesta.body.error).toMatchObject({
        codigo: 'SERVICIO_NO_DISPONIBLE',
        mensaje: 'La base de datos no responde',
      });
      expect(respuesta.body.error.correlationId).toBe(respuesta.headers['x-correlation-id']);
    });

    it('GET /docs-json publica /salud y el esquema de error', async () => {
      const respuesta = await http().get('/docs-json').expect(200);

      expect(respuesta.body.info.title).toBe('Wanakin API');
      expect(respuesta.body.paths).toHaveProperty('/salud');
      expect(respuesta.body.components.schemas).toHaveProperty('RespuestaErrorDto');
    });

    it('GET / lleva a la documentación', async () => {
      await http().get('/').expect(302).expect('Location', '/docs');
    });

    it('GET /docs muestra la página de Swagger', async () => {
      const respuesta = await http().get('/docs').expect(200);

      expect(respuesta.text).toContain('swagger-ui-dist@5.35.0');
    });
  });

  describe('correlationId', () => {
    it('genera uno si el cliente no lo manda y lo devuelve en la cabecera', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      const respuesta = await http().get('/salud').expect(200);

      expect(respuesta.headers['x-correlation-id']).toMatch(UUID);
    });

    it('usa el que manda el cliente si es válido', async () => {
      const respuesta = await http().get('/no-existe').set('x-correlation-id', 'orden-1042.pago_1').expect(404);

      expect(respuesta.headers['x-correlation-id']).toBe('orden-1042.pago_1');
      expect(respuesta.body.error.correlationId).toBe('orden-1042.pago_1');
    });

    it('reemplaza uno inválido en vez de copiarlo a logs y cabeceras', async () => {
      const respuesta = await http()
        .get('/no-existe')
        .set('x-correlation-id', '<script>alert(1)</script>')
        .expect(404);

      expect(respuesta.headers['x-correlation-id']).toMatch(UUID);
    });

    it('sigue disponible en el código después de leer el cuerpo', async () => {
      const respuesta = await http()
        .post('/prueba/eco')
        .set('x-correlation-id', 'eco-1')
        .send({ nombre: 'Dunk Low', cantidad: 2 })
        .expect(201);

      expect(respuesta.body.correlationId).toBe('eco-1');
    });
  });

  describe('formato de errores', () => {
    it('404 en una ruta que no existe, sin la query string', async () => {
      const respuesta = await http().get('/no-existe?email=ana@correo.com').expect(404);

      expect(respuesta.body).toEqual({
        error: {
          codigo: 'NO_ENCONTRADO',
          mensaje: 'No existe la ruta GET /no-existe',
          correlationId: respuesta.headers['x-correlation-id'],
        },
      });
    });

    it('400 con la lista de problemas cuando el cuerpo no cumple el esquema', async () => {
      const respuesta = await http().post('/prueba/eco').send({ nombre: '', cantidad: -1 }).expect(400);

      expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
      expect(respuesta.body.error.detalles.problemas).toHaveLength(2);
      expect(respuesta.body.error.detalles.problemas[0]).toMatch(/^nombre: /);
      expect(respuesta.body.error.correlationId).toMatch(UUID);
    });

    it('400 cuando el cuerpo no es un JSON válido', async () => {
      const respuesta = await http()
        .post('/prueba/eco')
        .set('content-type', 'application/json')
        .send('{"nombre": "Dunk",')
        .expect(400);

      expect(respuesta.body.error).toMatchObject({
        codigo: 'DATOS_INVALIDOS',
        mensaje: 'El cuerpo no es un JSON válido',
      });
      expect(respuesta.body.error.correlationId).toBe(respuesta.headers['x-correlation-id']);
    });

    it('413 cuando el cuerpo pasa el límite', async () => {
      const respuesta = await http()
        .post('/prueba/eco')
        .send({ nombre: 'x'.repeat(300 * 1024), cantidad: 1 })
        .expect(413);

      expect(respuesta.body.error.codigo).toBe('CUERPO_DEMASIADO_GRANDE');
      expect(respuesta.body.error.correlationId).toMatch(UUID);
    });

    it('500 genérico sin revelar el error interno', async () => {
      const respuesta = await http().get('/prueba/falla').expect(500);

      expect(respuesta.body.error.codigo).toBe('ERROR_INTERNO');
      expect(JSON.stringify(respuesta.body)).not.toContain('password');
      expect(respuesta.body.error.correlationId).toBe(respuesta.headers['x-correlation-id']);
    });
  });
});
