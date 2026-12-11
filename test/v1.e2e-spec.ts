import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from '../src/auth/auth.module.js';
import { LimitesModule } from '../src/comun/limites/limites.module.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { generarApiKey } from '../src/proyectos/api-key.js';
import type { Permiso } from '../src/proyectos/proyectos.schemas.js';
import { LIMITE_POR_CLAVE, PermisosGuard } from '../src/v1/permisos.guard.js';
import { RequierePermiso } from '../src/v1/permiso-requerido.js';
import { ZonaV1 } from '../src/v1/zona-v1.js';
import { crearApp, hasherDePrueba } from './crear-app.js';
import { crearBaseEnMemoria } from './soporte/base-en-memoria.js';

/** Una ruta de prueba que pide un permiso, para probar el 403 antes de que existan contactos. */
@ZonaV1()
@Controller('v1/prueba')
class ControladorPermiso {
  @Get('contactos')
  @RequierePermiso('contactos:leer')
  contactos() {
    return { ok: true };
  }
}

/** Como V1Module: la ruta de prueba necesita el guard y sus dependencias. */
@Module({
  imports: [AuthModule, LimitesModule],
  controllers: [ControladorPermiso],
  providers: [PermisosGuard],
})
class ModuloPrueba {}

describe('Zona /v1: API keys, permisos y límites (e2e, PostgreSQL en memoria)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let cerrarBase: () => Promise<void>;
  let proyectoId: string;

  beforeAll(async () => {
    ({ prisma, cerrar: cerrarBase } = await crearBaseEnMemoria());
  });

  afterAll(async () => {
    await cerrarBase();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE proyectos, usuarios CASCADE');
    proyectoId = (
      await prisma.proyecto.create({
        data: { nombre: 'WanaStreet', slug: 'wanastreet' },
      })
    ).id;
    // App nueva en cada prueba: el limitador en memoria empieza de cero.
    app = await crearApp({ prisma, modulos: [ModuloPrueba] });
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  async function nuevaClave(
    permisos: Permiso[] = ['notificaciones:enviar'],
    datos: { revocadaEn?: Date } = {},
  ) {
    const { apiKey, prefijo, hash } = generarApiKey();
    const fila = await prisma.apiKey.create({
      data: { proyectoId, nombre: 'x', permisos, prefijo, hash, ...datos },
    });
    return { apiKey, id: fila.id, prefijo };
  }

  it('una clave válida entra a GET /v1/yo y ve su proyecto y permisos', async () => {
    const { apiKey, prefijo } = await nuevaClave([
      'notificaciones:enviar',
      'contactos:leer',
    ]);

    const respuesta = await http()
      .get('/v1/yo')
      .auth(apiKey, { type: 'bearer' })
      .expect(200);

    expect(respuesta.body).toEqual({
      proyecto: { id: proyectoId, slug: 'wanastreet', nombre: 'WanaStreet' },
      prefijo,
      permisos: ['notificaciones:enviar', 'contactos:leer'],
    });
  });

  describe('401', () => {
    it('sin clave, con clave inventada, con formato raro o revocada', async () => {
      const { apiKey } = await nuevaClave();
      const revocada = await nuevaClave(['notificaciones:enviar'], {
        revocadaEn: new Date(),
      });
      const inventada = generarApiKey().apiKey;
      // Mismo id que una clave real, otro secreto.
      const secretoCambiado = `${apiKey.slice(0, -4)}AAAA`;

      const sinClave = await http().get('/v1/yo');
      expect(sinClave.status).toBe(401);
      expect(sinClave.headers['www-authenticate']).toMatch(/^Bearer/);
      for (const clave of [
        inventada,
        secretoCambiado,
        revocada.apiKey,
        'wk_corta',
        'cualquier-cosa',
      ]) {
        const respuesta = await http()
          .get('/v1/yo')
          .auth(clave, { type: 'bearer' });
        expect(respuesta.status).toBe(401);
        expect(respuesta.body.error.codigo).toBe('NO_AUTENTICADO');
      }
    });

    it('un JWT del panel no sirve en /v1, y una API key no sirve en /panel', async () => {
      const { apiKey } = await nuevaClave();
      await prisma.usuario.create({
        data: {
          email: 'admin@wanastreet.pe',
          nombre: 'Admin',
          passwordHash: await hasherDePrueba.hash('clave-larga-de-prueba'),
        },
      });
      const { body } = await http()
        .post('/panel/auth/login')
        .send({
          email: 'admin@wanastreet.pe',
          password: 'clave-larga-de-prueba',
        })
        .expect(200);

      await http()
        .get('/v1/yo')
        .auth(body.accessToken, { type: 'bearer' })
        .expect(401);
      await http()
        .get('/panel/proyectos')
        .auth(apiKey, { type: 'bearer' })
        .expect(401);
      await http()
        .get('/panel/auth/yo')
        .auth(apiKey, { type: 'bearer' })
        .expect(401);
    });
  });

  describe('403', () => {
    it('la clave no tiene el permiso de la ruta', async () => {
      const sinPermiso = await nuevaClave(['notificaciones:enviar']);
      const conPermiso = await nuevaClave(['contactos:leer']);

      const respuesta = await http()
        .get('/v1/prueba/contactos')
        .auth(sinPermiso.apiKey, { type: 'bearer' })
        .expect(403);
      expect(respuesta.body.error).toMatchObject({
        codigo: 'SIN_PERMISO',
        detalles: { permisoFaltante: 'contactos:leer' },
      });

      await http()
        .get('/v1/prueba/contactos')
        .auth(conPermiso.apiKey, { type: 'bearer' })
        .expect(200);
    });

    it('el proyecto está desactivado (la clave sigue sin revocar, pero no sirve)', async () => {
      const { apiKey } = await nuevaClave();
      await prisma.proyecto.update({
        where: { id: proyectoId },
        data: { activo: false },
      });

      const respuesta = await http()
        .get('/v1/yo')
        .auth(apiKey, { type: 'bearer' })
        .expect(403);
      expect(respuesta.body.error).toMatchObject({
        codigo: 'SIN_PERMISO',
        mensaje: 'El proyecto está desactivado',
      });
    });
  });

  describe('429', () => {
    it(`más de ${LIMITE_POR_CLAVE} peticiones por minuto con la misma clave`, async () => {
      const { apiKey } = await nuevaClave();
      for (let i = 0; i < LIMITE_POR_CLAVE; i++)
        await http().get('/v1/yo').auth(apiKey, { type: 'bearer' }).expect(200);

      const respuesta = await http()
        .get('/v1/yo')
        .auth(apiKey, { type: 'bearer' })
        .expect(429);
      expect(respuesta.body.error.codigo).toBe('DEMASIADAS_PETICIONES');
      expect(Number(respuesta.headers['retry-after'])).toBeGreaterThan(0);

      // Otra clave del mismo proyecto tiene su propio contador.
      await http()
        .get('/v1/yo')
        .auth((await nuevaClave()).apiKey, { type: 'bearer' })
        .expect(200);
    });

    it('el 6º login en un minuto desde la misma IP, antes de revisar la contraseña', async () => {
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/panel/auth/login')
          .send({ email: 'nadie@ejemplo.com', password: 'x' })
          .expect(401);
      }
      const respuesta = await http()
        .post('/panel/auth/login')
        .send({ email: 'nadie@ejemplo.com', password: 'x' })
        .expect(429);
      expect(respuesta.body.error.codigo).toBe('DEMASIADAS_PETICIONES');
      expect(Number(respuesta.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  it('marca el último uso de la clave, como mucho una vez por minuto', async () => {
    const { apiKey, id } = await nuevaClave();
    const ultimoUso = async () =>
      (await prisma.apiKey.findUniqueOrThrow({ where: { id } })).ultimoUso;

    await http().get('/v1/yo').auth(apiKey, { type: 'bearer' }).expect(200);
    await vi.waitFor(async () => expect(await ultimoUso()).not.toBeNull());
    const primero = await ultimoUso();

    await http().get('/v1/yo').auth(apiKey, { type: 'bearer' }).expect(200);
    await new Promise((listo) => setTimeout(listo, 200));
    expect(await ultimoUso()).toEqual(primero);
  });
});
