import { createHmac } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { UsuarioPanel } from '../src/auth/usuario.js';
import { UsuariosRepositorio } from '../src/auth/usuarios.repositorio.js';
import { crearApp, hasherDePrueba } from './crear-app.js';

const PASSWORD = 'una-contraseña-larga-de-prueba';
const ADMIN: UsuarioPanel = {
  id: '5b1f0a43-8c7e-4c2b-9a51-2f7d9e0c1a11',
  email: 'admin@wanastreet.pe',
  nombre: 'Administrador',
  rol: 'ADMIN',
};

/** Repositorio en memoria: se comporta como el real (solo devuelve usuarios activos). */
class UsuariosEnMemoria {
  activo = true;
  passwordHash = '';
  async buscarCredenciales(email: string) {
    return this.activo && email === ADMIN.email
      ? { usuario: { ...ADMIN }, passwordHash: this.passwordHash }
      : null;
  }
  async buscarActivoPorId(id: string) {
    return this.activo && id === ADMIN.id ? { ...ADMIN } : null;
  }
  async cambiarHash(_id: string, hash: string) {
    this.passwordHash = hash;
  }
}

/** Firma un JWT HS256 a mano, para probar tokens que la API no emitió. */
function firmarJwt(claims: Record<string, unknown>, clave: string): string {
  const b64 = (valor: object) =>
    Buffer.from(JSON.stringify(valor)).toString('base64url');
  const cuerpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`;
  return `${cuerpo}.${createHmac('sha256', clave).update(cuerpo).digest('base64url')}`;
}

describe('Panel: autenticación (e2e)', () => {
  let app: NestExpressApplication;
  const usuarios = new UsuariosEnMemoria();

  beforeAll(async () => {
    usuarios.passwordHash = await hasherDePrueba.hash(PASSWORD);
  });

  beforeEach(async () => {
    usuarios.activo = true;
    app = await crearApp({
      ajustar: (b) =>
        b.overrideProvider(UsuariosRepositorio).useValue(usuarios),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = (email: string, password: string) =>
    http().post('/panel/auth/login').send({ email, password });

  it('login correcto devuelve un token de 8 horas que sirve en /panel/auth/yo', async () => {
    const respuesta = await login(ADMIN.email, PASSWORD).expect(200);

    expect(respuesta.body).toEqual({
      accessToken: expect.any(String),
      tipo: 'Bearer',
      expiraEn: 8 * 3600,
    });

    const yo = await http()
      .get('/panel/auth/yo')
      .auth(respuesta.body.accessToken, { type: 'bearer' })
      .expect(200);
    expect(yo.body).toEqual(ADMIN);
    expect(JSON.stringify(yo.body)).not.toContain('passwordHash');
  });

  it('acepta el correo con mayúsculas y espacios', async () => {
    await login('  Admin@WanaStreet.PE ', PASSWORD).expect(200);
  });

  it('contraseña mala y correo inexistente responden exactamente igual', async () => {
    const mala = await login(ADMIN.email, 'otra-contraseña').expect(401);
    const inexistente = await login('nadie@wanastreet.pe', PASSWORD).expect(
      401,
    );

    const sinId = (cuerpo: { error: Record<string, unknown> }) => ({
      ...cuerpo.error,
      correlationId: undefined,
    });
    expect(sinId(mala.body)).toEqual(sinId(inexistente.body));
    expect(mala.body.error).toMatchObject({
      codigo: 'NO_AUTENTICADO',
      mensaje: 'Correo o contraseña incorrectos',
    });
  });

  it('un usuario desactivado no puede entrar', async () => {
    usuarios.activo = false;

    const respuesta = await login(ADMIN.email, PASSWORD).expect(401);

    expect(respuesta.body.error.mensaje).toBe(
      'Correo o contraseña incorrectos',
    );
  });

  it('desactivar al usuario corta su token en la siguiente petición', async () => {
    const { body } = await login(ADMIN.email, PASSWORD).expect(200);
    usuarios.activo = false;

    const respuesta = await http()
      .get('/panel/auth/yo')
      .auth(body.accessToken, { type: 'bearer' })
      .expect(401);

    expect(respuesta.body.error.codigo).toBe('NO_AUTENTICADO');
  });

  it('sin token: 401 en el formato de la API, con la cabecera WWW-Authenticate', async () => {
    const respuesta = await http().get('/panel/auth/yo').expect(401);

    expect(respuesta.body.error).toMatchObject({ codigo: 'NO_AUTENTICADO' });
    expect(respuesta.body.error.correlationId).toBe(
      respuesta.headers['x-correlation-id'],
    );
    expect(respuesta.headers['www-authenticate']).toMatch(/^Bearer/);
  });

  it('rechaza un token con otra clave, otro issuer u otra audience, o vencido', async () => {
    const ahora = Math.floor(Date.now() / 1000);
    const base = {
      sub: ADMIN.id,
      iss: 'wanakin',
      aud: 'wanakin-panel',
      iat: ahora,
      exp: ahora + 600,
    };
    const clave = process.env.JWT_SECRET as string;
    const tokens = [
      firmarJwt(base, 'otra-clave-de-32-bytes-o-mas-0123456789'),
      firmarJwt({ ...base, iss: 'otro-emisor' }, clave),
      firmarJwt({ ...base, aud: 'wanakin-v1' }, clave),
      firmarJwt({ ...base, iat: ahora - 7200, exp: ahora - 3600 }, clave),
      firmarJwt({ ...base, sub: 'no-es-un-uuid' }, clave),
    ];

    for (const token of tokens) {
      await http()
        .get('/panel/auth/yo')
        .auth(token, { type: 'bearer' })
        .expect(401);
    }
  });

  it('400 con un cuerpo inválido, sin repetir la contraseña en la respuesta', async () => {
    const respuesta = await login('no-es-un-correo', 'p'.repeat(300)).expect(
      400,
    );

    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(respuesta.body.error.detalles.problemas).toHaveLength(2);
    expect(JSON.stringify(respuesta.body)).not.toContain('ppppp');
  });

  it('las rutas públicas siguen abiertas', async () => {
    await http().get('/').expect(302);
  });
});
