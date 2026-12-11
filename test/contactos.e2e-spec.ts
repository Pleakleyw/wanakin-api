import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { sha256 } from '../src/comun/hash.js';
import { FORMATO_CODIGO } from '../src/contactos/codigo-vinculacion.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { generarApiKey } from '../src/proyectos/api-key.js';
import type { Permiso } from '../src/proyectos/proyectos.schemas.js';
import { INTENTOS_POR_CHAT } from '../src/telegram/vinculacion.service.js';
import { crearApp } from './crear-app.js';
import { crearBaseEnMemoria } from './soporte/base-en-memoria.js';

const SECRETO = 'secreto-del-webhook-de-prueba_0123456789abcdef';
const OTRO_SECRETO = 'secreto-del-otro-proyecto_0123456789abcdefghij';

describe('Contactos y vinculación con Telegram (e2e, PostgreSQL en memoria)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let cerrarBase: () => Promise<void>;
  let proyectoId: string;
  let otroProyectoId: string;
  let clave: string;

  beforeAll(async () => {
    ({ prisma, cerrar: cerrarBase } = await crearBaseEnMemoria());
  });

  afterAll(async () => {
    await cerrarBase();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE proyectos CASCADE');
    proyectoId = await nuevoProyecto('wanastreet', 'WanaStreet', SECRETO);
    otroProyectoId = await nuevoProyecto('otra', 'Otra tienda', OTRO_SECRETO);
    clave = await nuevaClave(proyectoId, [
      'contactos:leer',
      'contactos:escribir',
    ]);
    // App nueva en cada prueba: el límite por chat empieza de cero.
    app = await crearApp({ prisma });
  });

  afterEach(async () => {
    await app.close();
  });

  async function nuevoProyecto(
    slug: string,
    nombre: string,
    secreto: string | null,
  ): Promise<string> {
    const proyecto = await prisma.proyecto.create({
      data: {
        slug,
        nombre,
        // En estas pruebas el token no se usa: el webhook responde sin llamar a Telegram.
        telegramBotToken: secreto ? 'v1.token.cifrado.relleno' : null,
        telegramBotUsuario: secreto ? 'WanaStreetAvisosBot' : null,
        telegramWebhookSecretoHash: secreto ? sha256(secreto) : null,
      },
    });
    return proyecto.id;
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

  /** Lo que mandaría Telegram cuando alguien escribe al bot. */
  const webhook = (
    texto: string,
    chatId = 111,
    opciones: {
      secreto?: string | null;
      proyecto?: string;
      tipo?: string;
    } = {},
  ) => {
    const peticion = request(app.getHttpServer())
      .post(`/telegram/webhook/${opciones.proyecto ?? proyectoId}`)
      .send({
        update_id: 1,
        message: {
          text: texto,
          chat: { id: chatId, type: opciones.tipo ?? 'private' },
        },
      });
    const secreto = opciones.secreto === undefined ? SECRETO : opciones.secreto;
    return secreto === null
      ? peticion
      : peticion.set('X-Telegram-Bot-Api-Secret-Token', secreto);
  };

  async function codigoPara(alias: string, nombre = 'Admin'): Promise<string> {
    await v1('post', '/v1/contactos', { alias, nombre });
    const respuesta = await v1(
      'post',
      `/v1/contactos/${alias}/vincular-telegram`,
    ).expect(201);
    return respuesta.body.codigo as string;
  }

  describe('contactos', () => {
    it('crear, ver, editar y borrar (lógico: el alias queda libre y se borran sus datos)', async () => {
      const creado = await v1('post', '/v1/contactos', {
        alias: 'admin',
        nombre: 'Administrador',
        email: '  Admin@WanaStreet.PE ',
      }).expect(201);
      expect(creado.body).toEqual({
        alias: 'admin',
        nombre: 'Administrador',
        email: 'admin@wanastreet.pe',
        telegram: { vinculado: false, vinculadoEn: null },
        creadoEn: expect.any(String),
      });

      await v1('get', '/v1/contactos/admin').expect(200);
      const editado = await v1('patch', '/v1/contactos/admin', {
        nombre: 'Jefe',
        email: null,
      }).expect(200);
      expect(editado.body).toMatchObject({ nombre: 'Jefe', email: null });

      await v1('delete', '/v1/contactos/admin').expect(204);
      await v1('get', '/v1/contactos/admin').expect(404);
      await v1('delete', '/v1/contactos/admin').expect(404);
      await v1('post', '/v1/contactos', {
        alias: 'admin',
        nombre: 'Otro',
      }).expect(201);
    });

    it('lista paginada, solo los de mi proyecto y sin los borrados', async () => {
      for (const alias of ['a', 'b', 'c', 'borrado'])
        await v1('post', '/v1/contactos', { alias, nombre: alias });
      await v1('delete', '/v1/contactos/borrado').expect(204);
      const otraClave = await nuevaClave(otroProyectoId, [
        'contactos:escribir',
      ]);
      await v1(
        'post',
        '/v1/contactos',
        { alias: 'ajeno', nombre: 'x' },
        otraClave,
      );

      const primera = await v1('get', '/v1/contactos?limite=2').expect(200);
      expect(primera.body.datos.map((c: { alias: string }) => c.alias)).toEqual(
        ['c', 'b'],
      );
      const segunda = await v1(
        'get',
        `/v1/contactos?limite=2&cursor=${primera.body.siguienteCursor}`,
      ).expect(200);
      expect(segunda.body).toEqual({
        datos: [expect.objectContaining({ alias: 'a' })],
        siguienteCursor: null,
      });

      // El contacto de otro proyecto no existe para mí.
      await v1('get', '/v1/contactos/ajeno').expect(404);
    });

    it('409 con alias repetido y 400 con alias o email inválidos', async () => {
      await v1('post', '/v1/contactos', { alias: 'admin', nombre: 'x' }).expect(
        201,
      );
      const repetido = await v1('post', '/v1/contactos', {
        alias: 'admin',
        nombre: 'y',
      }).expect(409);
      expect(repetido.body.error.codigo).toBe('YA_EXISTE');

      for (const cuerpo of [
        { alias: 'Admin X', nombre: 'x' },
        { alias: 'ok', nombre: 'x', email: 'no-es-correo' },
        { alias: 'ok', nombre: 'x', telegramChatId: '1' },
      ])
        await v1('post', '/v1/contactos', cuerpo).expect(400);
    });

    it('403 si la clave no tiene el permiso', async () => {
      const soloLeer = await nuevaClave(proyectoId, ['contactos:leer']);
      const respuesta = await v1(
        'post',
        '/v1/contactos',
        { alias: 'x', nombre: 'x' },
        soloLeer,
      ).expect(403);
      expect(respuesta.body.error.detalles).toEqual({
        permisoFaltante: 'contactos:escribir',
      });
      await v1('get', '/v1/contactos', undefined, soloLeer).expect(200);
    });
  });

  describe('código de vinculación', () => {
    it('código de 8 caracteres, enlace al bot, sin caché, y en la base solo su hash', async () => {
      await v1('post', '/v1/contactos', { alias: 'admin', nombre: 'x' });
      const respuesta = await v1(
        'post',
        '/v1/contactos/admin/vincular-telegram',
      ).expect(201);

      const { codigo, enlace, expiraEn } = respuesta.body;
      expect(codigo).toMatch(FORMATO_CODIGO);
      expect(enlace).toBe(`https://t.me/WanaStreetAvisosBot?start=${codigo}`);
      const minutos = (new Date(expiraEn).getTime() - Date.now()) / 60_000;
      expect(minutos).toBeGreaterThan(14);
      expect(minutos).toBeLessThanOrEqual(15);
      expect(respuesta.headers['cache-control']).toBe('no-store');

      const [fila] = await prisma.codigoVinculacion.findMany();
      expect(fila.codigo).toBe(sha256(codigo));
    });

    it('422 si el proyecto no tiene bot; 404 si el contacto no existe', async () => {
      const sinBot = await nuevoProyecto('sin-bot', 'Sin bot', null);
      const claveSinBot = await nuevaClave(sinBot, ['contactos:escribir']);
      await v1(
        'post',
        '/v1/contactos',
        { alias: 'a', nombre: 'a' },
        claveSinBot,
      );
      const respuesta = await v1(
        'post',
        '/v1/contactos/a/vincular-telegram',
        undefined,
        claveSinBot,
      ).expect(422);
      expect(respuesta.body.error.codigo).toBe('PROYECTO_SIN_BOT');

      await v1('post', '/v1/contactos/nadie/vincular-telegram').expect(404);
    });
  });

  describe('webhook de Telegram', () => {
    it('/start <codigo> vincula al contacto y el bot contesta (sin mostrar el chat_id en la API)', async () => {
      const codigo = await codigoPara('admin');

      const respuesta = await webhook(`/start ${codigo}`, 987654321).expect(
        200,
      );
      expect(respuesta.body).toEqual({
        method: 'sendMessage',
        chat_id: 987654321,
        text: 'Listo, ya recibirás avisos de WanaStreet.',
      });

      const contacto = await v1('get', '/v1/contactos/admin').expect(200);
      expect(contacto.body.telegram).toEqual({
        vinculado: true,
        vinculadoEn: expect.any(String),
      });
      expect(contacto.text).not.toContain('987654321');
    });

    it('acepta el código en minúsculas y /start@Bot', async () => {
      const codigo = await codigoPara('admin');
      const respuesta = await webhook(
        `/start@WanaStreetAvisosBot ${codigo.toLowerCase()}`,
      ).expect(200);
      expect(respuesta.body.text).toContain('Listo');
    });

    it('un código reusado, vencido, reemplazado o de otro proyecto no sirve', async () => {
      const usado = await codigoPara('admin');
      await webhook(`/start ${usado}`, 1).expect(200);
      const reusado = await webhook(`/start ${usado}`, 2).expect(200);
      expect(reusado.body.text).toBe(
        'El código no es válido o ya venció. Pide uno nuevo.',
      );

      const vencido = await codigoPara('vencido');
      await prisma.codigoVinculacion.updateMany({
        where: { codigo: sha256(vencido) },
        data: { expiraEn: new Date(Date.now() - 1_000) },
      });
      expect((await webhook(`/start ${vencido}`, 3)).body.text).toContain(
        'no es válido',
      );

      // Al pedir otro código, el anterior deja de servir.
      const viejo = await codigoPara('dos');
      await v1('post', '/v1/contactos/dos/vincular-telegram').expect(201);
      expect((await webhook(`/start ${viejo}`, 4)).body.text).toContain(
        'no es válido',
      );

      // Un código de WanaStreet no sirve en el bot de otro proyecto.
      const ajeno = await codigoPara('tres');
      const enOtro = await webhook(`/start ${ajeno}`, 5, {
        proyecto: otroProyectoId,
        secreto: OTRO_SECRETO,
      }).expect(200);
      expect(enOtro.body.text).toContain('no es válido');
      expect((await webhook(`/start ${ajeno}`, 5)).body.text).toContain(
        'Listo',
      );
    });

    it('un chat ya vinculado a otro contacto se rechaza, y el código sigue sirviendo', async () => {
      await webhook(`/start ${await codigoPara('admin')}`, 111);
      const codigo = await codigoPara('trabajador-7');

      const ocupado = await webhook(`/start ${codigo}`, 111).expect(200);
      expect(ocupado.body.text).toBe(
        'Este Telegram ya está vinculado a otro contacto de WanaStreet.',
      );
      expect((await webhook(`/start ${codigo}`, 222)).body.text).toContain(
        'Listo',
      );
    });

    it('al borrar un contacto se borra su chat y su código pendiente', async () => {
      await webhook(`/start ${await codigoPara('admin')}`, 111);
      const pendiente = await codigoPara('otro');
      await v1('delete', '/v1/contactos/admin').expect(204);
      await v1('delete', '/v1/contactos/otro').expect(204);

      const filas = await prisma.contacto.findMany();
      for (const fila of filas) {
        expect(fila.telegramChatId).toBeNull();
        expect(fila.email).toBeNull();
      }
      expect((await webhook(`/start ${pendiente}`, 333)).body.text).toContain(
        'no es válido',
      );
    });

    it(`${INTENTOS_POR_CHAT} intentos por minuto por chat; otro chat sigue pudiendo`, async () => {
      const codigo = await codigoPara('admin');
      for (let i = 0; i < INTENTOS_POR_CHAT; i++)
        await webhook('/start ZZZZZZZZ', 111).expect(200);

      const limitado = await webhook(`/start ${codigo}`, 111).expect(200);
      expect(limitado.body.text).toBe(
        'Demasiados intentos. Espera un minuto y vuelve a intentarlo.',
      );
      expect((await webhook(`/start ${codigo}`, 222)).body.text).toContain(
        'Listo',
      );
    });

    it('401 si el secreto no coincide, falta, o el proyecto no tiene webhook', async () => {
      const sinWebhook = await nuevoProyecto('sin-webhook', 'x', null);
      for (const [secreto, proyecto] of [
        ['otro-secreto', proyectoId],
        [null, proyectoId],
        [OTRO_SECRETO, proyectoId],
        [SECRETO, sinWebhook],
        [SECRETO, 'no-es-un-uuid'],
        [SECRETO, '7b1e3c1a-2f5d-4c8e-9a6b-0d4e5f6a7b8c'],
      ] as const) {
        const respuesta = await webhook('/start ABCDEFGH', 1, {
          secreto,
          proyecto,
        });
        expect(respuesta.status).toBe(401);
        expect(respuesta.body.error.codigo).toBe('NO_AUTENTICADO');
      }
    });

    it('ignora lo que no es /start de un chat privado, y avisa si el proyecto está desactivado', async () => {
      expect((await webhook('hola').expect(200)).body).toEqual({});
      expect(
        (await webhook('/start ABCDEFGH', -100, { tipo: 'group' }).expect(200))
          .body,
      ).toEqual({});
      expect((await webhook('/start').expect(200)).body.text).toBe(
        'Hola. Para recibir avisos de WanaStreet, abre el enlace que te dieron.',
      );

      const codigo = await codigoPara('admin');
      await prisma.proyecto.update({
        where: { id: proyectoId },
        data: { activo: false },
      });
      expect((await webhook(`/start ${codigo}`)).body.text).toBe(
        'Este servicio de avisos no está activo.',
      );
    });
  });
});
