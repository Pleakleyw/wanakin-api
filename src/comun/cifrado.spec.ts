import { randomBytes } from 'node:crypto';
import { cifrar, descifrar, leerClaveCifrado } from './cifrado.js';

describe('cifrado AES-256-GCM', () => {
  const clave = randomBytes(32);
  const contexto =
    'proyecto:5b1f0a43-8c7e-4c2b-9a51-2f7d9e0c1a11:telegramBotToken';
  const token = '123456789:AAH-un_token_de_bot_de_prueba_0123456789';

  it('ida y vuelta', () => {
    expect(descifrar(cifrar(token, clave, contexto), clave, contexto)).toBe(
      token,
    );
  });

  it('el texto cifrado no contiene el original y cambia cada vez (IV aleatorio)', () => {
    const a = cifrar(token, clave, contexto);
    const b = cifrar(token, clave, contexto);
    expect(a).not.toBe(b);
    expect(a).not.toContain(token);
    expect(a).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
  });

  it('rechaza un texto cifrado alterado', () => {
    const partes = cifrar(token, clave, contexto).split('.');
    const datos = Buffer.from(partes[3], 'base64url');
    datos[0] ^= 1;
    partes[3] = datos.toString('base64url');
    expect(() => descifrar(partes.join('.'), clave, contexto)).toThrow();
  });

  it('rechaza otro contexto (copiado a otro proyecto) y otra clave', () => {
    const guardado = cifrar(token, clave, contexto);
    expect(() =>
      descifrar(guardado, clave, 'proyecto:otro:telegramBotToken'),
    ).toThrow();
    expect(() => descifrar(guardado, randomBytes(32), contexto)).toThrow();
  });

  it('rechaza formatos desconocidos', () => {
    expect(() => descifrar('texto-plano', clave, contexto)).toThrow('Formato');
    expect(() => descifrar('v2.a.b.c', clave, contexto)).toThrow('Formato');
  });

  it('la clave debe tener 32 bytes', () => {
    expect(
      leerClaveCifrado(randomBytes(32).toString('base64url')),
    ).toHaveLength(32);
    expect(() =>
      leerClaveCifrado(randomBytes(16).toString('base64url')),
    ).toThrow('32 bytes');
    // Un carácter inválido no se ignora en silencio.
    expect(() =>
      leerClaveCifrado(
        `${randomBytes(32).toString('base64url').slice(0, 42)}!`,
      ),
    ).toThrow('32 bytes');
  });
});
