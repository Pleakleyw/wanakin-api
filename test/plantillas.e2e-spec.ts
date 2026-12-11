import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { generarApiKey } from '../src/proyectos/api-key.js';
import type { Permiso } from '../src/proyectos/proyectos.schemas.js';
import { crearApp } from './crear-app.js';
import { crearBaseEnMemoria } from './soporte/base-en-memoria.js';

const ORDEN = {
  clave: 'orden_por_revisar',
  telegramTexto: '🛒 <b>Orden #{orden}</b>: {producto}. Revísala: {enlace}',
  correoAsunto: 'Orden #{orden} pendiente',
  correoHtml: '<p>{producto}</p><a href="{enlace}">Revisar la orden</a>',
};
const VARIABLES = {
  orden: 1042,
  producto: 'Off-White Dunk Low',
  enlace: 'https://wanastreet.pe/admin/ordenes/1042',
};

describe('Plantillas (e2e, PostgreSQL en memoria)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let cerrarBase: () => Promise<void>;
  let proyectoId: string;
  let clave: string;

  beforeAll(async () => {
    ({ prisma, cerrar: cerrarBase } = await crearBaseEnMemoria());
    app = await crearApp({ prisma });
  });

  afterAll(async () => {
    await app.close();
    await cerrarBase();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE proyectos CASCADE');
    proyectoId = await nuevoProyecto('wanastreet');
    clave = await nuevaClave(proyectoId, [
      'plantillas:leer',
      'plantillas:escribir',
    ]);
  });

  async function nuevoProyecto(slug: string): Promise<string> {
    return (await prisma.proyecto.create({ data: { slug, nombre: slug } })).id;
  }

  async function nuevaClave(id: string, permisos: Permiso[]): Promise<string> {
    const { apiKey, prefijo, hash } = generarApiKey();
    await prisma.apiKey.create({
      data: { proyectoId: id, nombre: 'x', permisos, prefijo, hash },
    });
    return apiKey;
  }

  const v1 = (
    metodo: 'get' | 'post' | 'patch' | 'delete',
    ruta: string,
    cuerpo?: object,
    conClave = clave,
  ) => {
    const peticion = request(app.getHttpServer())
      [metodo](ruta)
      .auth(conClave, { type: 'bearer' });
    return cuerpo ? peticion.send(cuerpo) : peticion;
  };

  describe('crear, ver, editar y borrar', () => {
    it('la respuesta dice qué canales tiene y qué variables usa', async () => {
      const creada = await v1('post', '/v1/plantillas', ORDEN).expect(201);
      expect(creada.body).toMatchObject({
        ...ORDEN,
        canales: ['telegram', 'correo'],
        variables: ['orden', 'producto', 'enlace'],
      });

      await v1('get', '/v1/plantillas/orden_por_revisar').expect(200);
      const lista = await v1('get', '/v1/plantillas').expect(200);
      expect(lista.body.datos).toHaveLength(1);

      await v1('delete', '/v1/plantillas/orden_por_revisar').expect(204);
      await v1('get', '/v1/plantillas/orden_por_revisar').expect(404);
      await v1('delete', '/v1/plantillas/orden_por_revisar').expect(404);
    });

    it('409 con clave repetida; la de otro proyecto no existe para mí', async () => {
      await v1('post', '/v1/plantillas', ORDEN).expect(201);
      const repetida = await v1('post', '/v1/plantillas', ORDEN).expect(409);
      expect(repetida.body.error.codigo).toBe('YA_EXISTE');

      const otraClave = await nuevaClave(await nuevoProyecto('otra'), [
        'plantillas:leer',
      ]);
      await v1(
        'get',
        '/v1/plantillas/orden_por_revisar',
        undefined,
        otraClave,
      ).expect(404);
    });

    it.each([
      ['sin ningún canal', { clave: 'x' }],
      ['Telegram vacío', { clave: 'x', telegramTexto: '   ' }],
      ['asunto sin cuerpo', { clave: 'x', correoAsunto: 'Hola' }],
      ['cuerpo sin asunto', { clave: 'x', correoHtml: '<p>Hola</p>' }],
      ['asunto con salto de línea', { ...ORDEN, correoAsunto: 'Hola\nBcc: x' }],
      ['clave con mayúsculas', { ...ORDEN, clave: 'Orden-1' }],
      [
        'Telegram de más de 4096',
        { clave: 'x', telegramTexto: 'x'.repeat(4097) },
      ],
      ['correo de más de 100 KB', { ...ORDEN, correoHtml: 'ñ'.repeat(60_000) }],
    ])('400 al crear: %s', async (_, cuerpo) => {
      const respuesta = await v1('post', '/v1/plantillas', cuerpo).expect(400);
      expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    });

    it('editar: null quita un canal, pero no puede quedar sin ninguno', async () => {
      await v1('post', '/v1/plantillas', ORDEN).expect(201);
      const ruta = '/v1/plantillas/orden_por_revisar';

      const sinTelegram = await v1('patch', ruta, {
        telegramTexto: null,
      }).expect(200);
      expect(sinTelegram.body.canales).toEqual(['correo']);

      const sinCanales = await v1('patch', ruta, {
        correoAsunto: null,
        correoHtml: null,
      }).expect(400);
      expect(sinCanales.body.error.detalles.problemas).toEqual([
        'telegramTexto: la plantilla necesita al menos un canal (Telegram, o correo con asunto y cuerpo)',
      ]);
      const asuntoSolo = await v1('patch', ruta, { correoHtml: null }).expect(
        400,
      );
      expect(asuntoSolo.body.error.detalles.problemas[0]).toContain(
        'van juntos',
      );

      await v1('patch', ruta, {}).expect(400);
      await v1('patch', ruta, { clave: 'otra' }).expect(400);
      const editada = await v1('patch', ruta, {
        telegramTexto: 'Orden {orden}',
      }).expect(200);
      expect(editada.body.canales).toEqual(['telegram', 'correo']);
    });

    it('dos ediciones a la vez no pueden dejarla sin canales', async () => {
      await v1('post', '/v1/plantillas', ORDEN).expect(201);
      const ruta = '/v1/plantillas/orden_por_revisar';
      const resultados = await Promise.all([
        v1('patch', ruta, { telegramTexto: null }),
        v1('patch', ruta, { correoAsunto: null, correoHtml: null }),
      ]);
      expect(resultados.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 400,
      ]);
      const final = await v1('get', ruta).expect(200);
      expect(final.body.canales).toHaveLength(1);
    });

    it('403 si la clave no tiene el permiso', async () => {
      const soloLeer = await nuevaClave(proyectoId, ['plantillas:leer']);
      const respuesta = await v1(
        'post',
        '/v1/plantillas',
        ORDEN,
        soloLeer,
      ).expect(403);
      expect(respuesta.body.error.detalles.permisoFaltante).toBe(
        'plantillas:escribir',
      );
    });
  });

  describe('vista previa', () => {
    beforeEach(async () => {
      await v1('post', '/v1/plantillas', ORDEN).expect(201);
    });
    const vista = (cuerpo: object) =>
      v1('post', '/v1/plantillas/orden_por_revisar/vista-previa', cuerpo);

    it('arma todos los canales, con los valores escapados', async () => {
      const respuesta = await vista({
        variables: { ...VARIABLES, producto: '<b>Dunk</b>' },
      }).expect(200);
      expect(respuesta.body).toEqual({
        telegram: {
          texto:
            '🛒 <b>Orden #1042</b>: &lt;b&gt;Dunk&lt;/b&gt;. Revísala: https://wanastreet.pe/admin/ordenes/1042',
        },
        correo: {
          asunto: 'Orden #1042 pendiente',
          html: '<p>&lt;b&gt;Dunk&lt;/b&gt;</p><a href="https://wanastreet.pe/admin/ordenes/1042">Revisar la orden</a>',
        },
      });
    });

    it('solo los canales pedidos', async () => {
      const respuesta = await vista({
        variables: VARIABLES,
        canales: ['correo'],
      }).expect(200);
      expect(Object.keys(respuesta.body)).toEqual(['correo']);
    });

    it('422 VARIABLE_FALTANTE', async () => {
      const respuesta = await vista({ variables: { orden: 1 } }).expect(422);
      expect(respuesta.body.error).toMatchObject({
        codigo: 'VARIABLE_FALTANTE',
        mensaje:
          "Faltan las variables 'producto', 'enlace' de la plantilla 'orden_por_revisar'",
        detalles: { faltantes: ['producto', 'enlace'] },
      });
    });

    it('422 ENLACE_INVALIDO: javascript: bloqueado', async () => {
      const respuesta = await vista({
        variables: {
          ...VARIABLES,
          enlace: 'javascript:alert(document.cookie)',
        },
      }).expect(422);
      expect(respuesta.body.error).toMatchObject({
        codigo: 'ENLACE_INVALIDO',
        detalles: { variable: 'enlace' },
      });
    });

    it('422 PLANTILLA_SIN_CANAL; 400 con variables o canales inválidos; 404 si no existe', async () => {
      await v1('patch', '/v1/plantillas/orden_por_revisar', {
        correoAsunto: null,
        correoHtml: null,
      }).expect(200);
      const sinCanal = await vista({
        variables: VARIABLES,
        canales: ['correo'],
      }).expect(422);
      expect(sinCanal.body.error.codigo).toBe('PLANTILLA_SIN_CANAL');

      await vista({ variables: { 'no-vale': 1 } }).expect(400);
      await vista({ variables: { objeto: { a: 1 } } }).expect(400);
      await vista({ variables: VARIABLES, canales: ['whatsapp'] }).expect(400);
      await v1('post', '/v1/plantillas/nada/vista-previa', {
        variables: {},
      }).expect(404);
    });
  });
});
