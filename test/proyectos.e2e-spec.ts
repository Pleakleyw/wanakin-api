import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { descifrar, leerClaveCifrado } from '../src/comun/cifrado.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { hashApiKey } from '../src/proyectos/api-key.js';
import { MAX_CLAVES_ACTIVAS } from '../src/proyectos/proyectos.schemas.js';
import { sha256 } from '../src/comun/hash.js';
import { crearApp, hasherDePrueba } from './crear-app.js';
import { crearBaseEnMemoria } from './soporte/base-en-memoria.js';
import { TelegramFalso } from './soporte/telegram-falso.js';

const TOKEN_BOT = '7012345678:AAH_token-de-bot-de-prueba_0123456789abc';
const PASSWORD = 'contraseña-del-admin-de-prueba';

describe('Panel: proyectos y API keys (e2e, PostgreSQL en memoria)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let cerrarBase: () => Promise<void>;
  let jwt: string;
  let telegram: TelegramFalso;
  /** Todos los cuerpos de respuesta, para revisar al final que ninguno filtra secretos. */
  const respuestas: { creaClave: boolean; texto: string }[] = [];

  beforeAll(async () => {
    ({ prisma, cerrar: cerrarBase } = await crearBaseEnMemoria());
    await prisma.usuario.create({
      data: {
        email: 'admin@wanastreet.pe',
        nombre: 'Admin',
        passwordHash: await hasherDePrueba.hash(PASSWORD),
      },
    });
    telegram = new TelegramFalso();
    app = await crearApp({ prisma, telegram });
    const login = await request(app.getHttpServer())
      .post('/panel/auth/login')
      .send({ email: 'admin@wanastreet.pe', password: PASSWORD })
      .expect(200);
    jwt = login.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await cerrarBase();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE proyectos CASCADE');
    telegram.modo = 'normal';
  });

  /** Petición autenticada que guarda el cuerpo de la respuesta. */
  const panel = (
    metodo: 'get' | 'post' | 'patch' | 'put' | 'delete',
    ruta: string,
    cuerpo?: object,
  ) => {
    const peticion = request(app.getHttpServer())
      [metodo](ruta)
      .auth(jwt, { type: 'bearer' });
    return (cuerpo ? peticion.send(cuerpo) : peticion).then((respuesta) => {
      respuestas.push({
        creaClave: metodo === 'post' && ruta.endsWith('/claves'),
        texto: respuesta.text,
      });
      return respuesta;
    });
  };
  const crearProyecto = async (slug = 'wanastreet') =>
    (await panel('post', '/panel/proyectos', { nombre: 'WanaStreet', slug }))
      .body as { id: string };

  describe('proyectos', () => {
    it('crea, ve, edita, desactiva y reactiva', async () => {
      const creado = await panel('post', '/panel/proyectos', {
        nombre: 'WanaStreet',
        slug: 'wanastreet',
        correoRemitente: ' avisos@wanastreet.pe ',
      });
      expect(creado.status).toBe(201);
      expect(creado.body).toMatchObject({
        nombre: 'WanaStreet',
        slug: 'wanastreet',
        limitePorMinuto: 30,
        activo: true,
        correoRemitente: 'avisos@wanastreet.pe',
        telegram: { configurado: false, botUsuario: null, webhook: false },
      });
      const id = creado.body.id;

      await panel('patch', `/panel/proyectos/${id}`, {
        limitePorMinuto: 60,
        correoRemitente: null,
      }).then((r) =>
        expect(r.body).toMatchObject({
          limitePorMinuto: 60,
          correoRemitente: null,
        }),
      );
      expect((await panel('delete', `/panel/proyectos/${id}`)).status).toBe(
        204,
      );
      expect((await panel('get', `/panel/proyectos/${id}`)).body.activo).toBe(
        false,
      );
      expect(
        (await panel('patch', `/panel/proyectos/${id}`, { activo: true })).body
          .activo,
      ).toBe(true);
    });

    it('slug repetido → 409 YA_EXISTE; slug inválido o campos de más → 400', async () => {
      await crearProyecto();
      const repetido = await panel('post', '/panel/proyectos', {
        nombre: 'Otra',
        slug: 'wanastreet',
      });
      expect(repetido.status).toBe(409);
      expect(repetido.body.error.codigo).toBe('YA_EXISTE');

      expect(
        (
          await panel('post', '/panel/proyectos', {
            nombre: 'X',
            slug: 'Con Mayúsculas',
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await panel('post', '/panel/proyectos', {
            nombre: 'X',
            slug: 'x-y-z',
            activo: false,
          })
        ).status,
      ).toBe(400);
    });

    it('PATCH vacío → 400; el slug no se puede cambiar', async () => {
      const { id } = await crearProyecto();
      expect((await panel('patch', `/panel/proyectos/${id}`, {})).status).toBe(
        400,
      );
      expect(
        (await panel('patch', `/panel/proyectos/${id}`, { slug: 'otro' }))
          .status,
      ).toBe(400);
    });

    it('id inexistente o que no es uuid → 404', async () => {
      for (const id of ['5b1f0a43-8c7e-4c2b-9a51-2f7d9e0c1a11', 'no-es-uuid']) {
        const respuesta = await panel('get', `/panel/proyectos/${id}`);
        expect(respuesta.status).toBe(404);
        expect(respuesta.body.error.codigo).toBe('NO_ENCONTRADO');
      }
      expect(
        (
          await panel(
            'patch',
            '/panel/proyectos/5b1f0a43-8c7e-4c2b-9a51-2f7d9e0c1a11',
            { nombre: 'x' },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await panel(
            'delete',
            '/panel/proyectos/5b1f0a43-8c7e-4c2b-9a51-2f7d9e0c1a11',
          )
        ).status,
      ).toBe(404);
    });

    it('pagina por cursor sin repetir ni saltarse ninguno', async () => {
      for (let i = 1; i <= 5; i++) await crearProyecto(`proyecto-${i}`);

      const vistos: string[] = [];
      let cursor: string | null = null;
      let paginas = 0;
      do {
        const respuesta = await panel(
          'get',
          `/panel/proyectos?limite=2${cursor ? `&cursor=${cursor}` : ''}`,
        );
        expect(respuesta.status).toBe(200);
        vistos.push(
          ...respuesta.body.datos.map((p: { slug: string }) => p.slug),
        );
        cursor = respuesta.body.siguienteCursor;
        paginas++;
      } while (cursor);

      expect(paginas).toBe(3);
      expect(vistos).toEqual([
        'proyecto-5',
        'proyecto-4',
        'proyecto-3',
        'proyecto-2',
        'proyecto-1',
      ]);
      expect((await panel('get', '/panel/proyectos?limite=500')).status).toBe(
        400,
      );
    });

    it('sin token → 401', async () => {
      const respuesta = await request(app.getHttpServer())
        .get('/panel/proyectos')
        .expect(401);
      expect(respuesta.body.error.codigo).toBe('NO_AUTENTICADO');
    });
  });

  describe('token del bot', () => {
    it('se confirma con Telegram, registra el webhook y se guarda cifrado (atado al proyecto)', async () => {
      const { id } = await crearProyecto();
      const respuesta = await panel('put', `/panel/proyectos/${id}/telegram`, {
        token: TOKEN_BOT,
      });

      expect(respuesta.status).toBe(200);
      // El usuario del bot lo dice Telegram (getMe), no el admin.
      expect(respuesta.body.telegram).toEqual({
        configurado: true,
        botUsuario: 'WanaStreetAvisosBot',
        webhook: true,
      });

      // El webhook apunta a este proyecto, y en la base solo queda el hash de su secreto.
      const webhook = telegram.webhooks.at(-1);
      expect(webhook).toMatchObject({
        token: TOKEN_BOT,
        url: `https://wanakin.test/telegram/webhook/${id}`,
      });
      expect(webhook?.secreto).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const fila = await prisma.proyecto.findUniqueOrThrow({ where: { id } });
      expect(fila.telegramWebhookSecretoHash).toBe(
        sha256(webhook?.secreto ?? ''),
      );
      expect(fila.telegramBotToken).toMatch(/^v1\./);
      expect(fila.telegramBotToken).not.toContain(TOKEN_BOT);
      const clave = leerClaveCifrado(process.env.CIFRADO_CLAVE as string);
      expect(
        descifrar(
          fila.telegramBotToken as string,
          clave,
          `proyecto:${id}:telegramBotToken`,
        ),
      ).toBe(TOKEN_BOT);
    });

    it('rechaza un token con forma inválida o que Telegram no reconoce, sin guardar nada', async () => {
      const { id } = await crearProyecto();
      const ruta = `/panel/proyectos/${id}/telegram`;
      expect((await panel('put', ruta, { token: 'abc' })).status).toBe(400);

      telegram.modo = 'rechaza';
      const rechazado = await panel('put', ruta, { token: TOKEN_BOT });
      expect(rechazado.status).toBe(400);
      expect(rechazado.body.error.mensaje).toContain(
        'Telegram rechazó el token',
      );

      telegram.modo = 'caido';
      expect((await panel('put', ruta, { token: TOKEN_BOT })).status).toBe(503);

      const fila = await prisma.proyecto.findUniqueOrThrow({ where: { id } });
      expect(fila.telegramBotToken).toBeNull();
    });

    it('404 si el proyecto no existe, antes de llamar a Telegram', async () => {
      const antes = telegram.webhooks.length;
      const respuesta = await panel(
        'put',
        '/panel/proyectos/7b1e3c1a-2f5d-4c8e-9a6b-0d4e5f6a7b8c/telegram',
        { token: TOKEN_BOT },
      );
      expect(respuesta.status).toBe(404);
      expect(telegram.webhooks.length).toBe(antes);
    });
  });

  describe('API keys', () => {
    it('la clave completa sale una sola vez, sin caché, y en la base solo queda su hash', async () => {
      const { id } = await crearProyecto();
      const creada = await panel('post', `/panel/proyectos/${id}/claves`, {
        nombre: 'Servidor de producción',
        permisos: ['notificaciones:enviar', 'contactos:escribir'],
      });

      expect(creada.status).toBe(201);
      expect(creada.headers['cache-control']).toBe('no-store');
      expect(creada.body.apiKey).toMatch(/^wk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}$/);
      expect(creada.body.apiKey.startsWith(`${creada.body.prefijo}_`)).toBe(
        true,
      );
      expect(creada.body.activa).toBe(true);

      const fila = await prisma.apiKey.findUniqueOrThrow({
        where: { id: creada.body.id },
      });
      expect(fila.hash).toBe(hashApiKey(creada.body.apiKey));

      const lista = await panel('get', `/panel/proyectos/${id}/claves`);
      expect(lista.body.datos).toHaveLength(1);
      expect(lista.body.datos[0]).not.toHaveProperty('apiKey');
      expect(lista.body.datos[0]).not.toHaveProperty('hash');
    });

    it('permisos vacíos, repetidos o inventados → 400', async () => {
      const { id } = await crearProyecto();
      for (const permisos of [
        [],
        ['contactos:leer', 'contactos:leer'],
        ['todo:hacer'],
      ]) {
        expect(
          (
            await panel('post', `/panel/proyectos/${id}/claves`, {
              nombre: 'x',
              permisos,
            })
          ).status,
        ).toBe(400);
      }
    });

    it('revocar es idempotente y conserva la fecha original', async () => {
      const { id } = await crearProyecto();
      const { body: clave } = await panel(
        'post',
        `/panel/proyectos/${id}/claves`,
        { nombre: 'x', permisos: ['contactos:leer'] },
      );

      expect(
        (await panel('delete', `/panel/proyectos/${id}/claves/${clave.id}`))
          .status,
      ).toBe(204);
      const primera = (
        await prisma.apiKey.findUniqueOrThrow({ where: { id: clave.id } })
      ).revocadaEn;
      expect(primera).not.toBeNull();

      expect(
        (await panel('delete', `/panel/proyectos/${id}/claves/${clave.id}`))
          .status,
      ).toBe(204);
      const segunda = (
        await prisma.apiKey.findUniqueOrThrow({ where: { id: clave.id } })
      ).revocadaEn;
      expect(segunda).toEqual(primera);
    });

    it('no se puede revocar la clave de otro proyecto', async () => {
      const a = await crearProyecto('proyecto-a');
      const b = await crearProyecto('proyecto-b');
      const { body: clave } = await panel(
        'post',
        `/panel/proyectos/${a.id}/claves`,
        { nombre: 'x', permisos: ['contactos:leer'] },
      );

      expect(
        (await panel('delete', `/panel/proyectos/${b.id}/claves/${clave.id}`))
          .status,
      ).toBe(404);
      expect(
        (await prisma.apiKey.findUniqueOrThrow({ where: { id: clave.id } }))
          .revocadaEn,
      ).toBeNull();
    });

    it(`máximo ${MAX_CLAVES_ACTIVAS} claves activas; revocar una deja crear otra`, async () => {
      const { id } = await crearProyecto();
      let ultima = '';
      for (let i = 0; i < MAX_CLAVES_ACTIVAS; i++) {
        ultima = (
          await panel('post', `/panel/proyectos/${id}/claves`, {
            nombre: `c${i}`,
            permisos: ['contactos:leer'],
          })
        ).body.id;
      }
      const demas = await panel('post', `/panel/proyectos/${id}/claves`, {
        nombre: 'una más',
        permisos: ['contactos:leer'],
      });
      expect(demas.status).toBe(422);
      expect(demas.body.error.codigo).toBe('LIMITE_CLAVES');

      await panel('delete', `/panel/proyectos/${id}/claves/${ultima}`);
      expect(
        (
          await panel('post', `/panel/proyectos/${id}/claves`, {
            nombre: 'una más',
            permisos: ['contactos:leer'],
          })
        ).status,
      ).toBe(201);
    });
  });

  it('ninguna respuesta muestra secretos (salvo la clave en su propia creación)', async () => {
    const { id } = await crearProyecto('revision-secretos');
    await panel('put', `/panel/proyectos/${id}/telegram`, {
      token: TOKEN_BOT,
    });
    await panel('post', `/panel/proyectos/${id}/claves`, {
      nombre: 'x',
      permisos: ['contactos:leer'],
    });
    await panel('get', `/panel/proyectos/${id}`);
    await panel('get', '/panel/proyectos');
    await panel('get', `/panel/proyectos/${id}/claves`);
    await panel('patch', `/panel/proyectos/${id}`, { nombre: 'Otro nombre' });

    const proyecto = await prisma.proyecto.findUniqueOrThrow({ where: { id } });
    const filasClaves = await prisma.apiKey.findMany();
    const secretos = [
      TOKEN_BOT,
      proyecto.telegramBotToken as string,
      proyecto.telegramWebhookSecretoHash as string,
      ...telegram.webhooks.map((w) => w.secreto),
      ...filasClaves.map((c) => c.hash),
    ];
    for (const { texto, creaClave } of respuestas) {
      for (const secreto of secretos) expect(texto).not.toContain(secreto);
      expect(texto).not.toMatch(
        /telegramBotToken|telegramWebhookSecretoHash|passwordHash|"hash"/,
      );
      // La clave completa solo aparece en la respuesta que la crea.
      if (!creaClave)
        expect(texto).not.toMatch(/wk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}/);
    }
    expect(respuestas.length).toBeGreaterThan(40);
  });
});
