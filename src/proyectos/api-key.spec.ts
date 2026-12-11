import { generarApiKey, hashApiKey } from './api-key.js';

// El patrón que acepta el ApiKeyProvider de @nestjs/authentication (utils/api-key.util.js).
const FORMATO_DE_LA_LIBRERIA =
  /^([a-z][a-z0-9]{0,15})_([0-9a-f]{16})_([A-Za-z0-9_-]{43})$/;

describe('generarApiKey', () => {
  it('genera claves con el formato del paquete oficial y prefijo wk', () => {
    const { apiKey, prefijo } = generarApiKey();
    const partes = FORMATO_DE_LA_LIBRERIA.exec(apiKey);
    expect(partes?.[1]).toBe('wk');
    expect(prefijo).toBe(`wk_${partes?.[2]}`);
  });

  it('guarda el SHA-256 en base64url, nunca la clave', () => {
    const { apiKey, hash } = generarApiKey();
    expect(hash).toBe(hashApiKey(apiKey));
    expect(hash).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).not.toContain(apiKey.split('_')[2]);
  });

  it('nunca repite', () => {
    const claves = new Set(
      Array.from({ length: 200 }, () => generarApiKey().apiKey),
    );
    expect(claves.size).toBe(200);
  });
});
