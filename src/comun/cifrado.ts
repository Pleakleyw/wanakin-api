import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITMO = 'aes-256-gcm';
const VERSION = 'v1';
const LARGO_IV = 12;
const LARGO_TAG = 16;

/** La clave de CIFRADO_CLAVE: 32 bytes en base64url. Se genera con randomBytes(32).toString('base64url'). */
export function leerClaveCifrado(texto: string): Buffer {
  // Buffer.from ignora en silencio los caracteres inválidos: se valida el texto antes.
  if (!FORMATO_CLAVE.test(texto)) {
    throw new Error(
      'CIFRADO_CLAVE debe ser de 32 bytes en base64url (43 caracteres)',
    );
  }
  return Buffer.from(texto, 'base64url');
}

/** 32 bytes en base64url: 43 caracteres. */
export const FORMATO_CLAVE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Cifra un secreto con AES-256-GCM. `contexto` (p. ej. "proyecto:<id>:telegramBotToken") va
 * como dato autenticado: el texto cifrado solo se puede descifrar con ese mismo contexto, así
 * que copiarlo a otra fila o a otro campo no sirve de nada.
 * Formato: "v1.<iv>.<tag>.<cifrado>" en base64url (el "v1" permite cambiar de clave más adelante).
 */
export function cifrar(texto: string, clave: Buffer, contexto: string): string {
  const iv = randomBytes(LARGO_IV);
  const cifrador = createCipheriv(ALGORITMO, clave, iv);
  cifrador.setAAD(Buffer.from(contexto, 'utf8'));
  const cifrado = Buffer.concat([
    cifrador.update(texto, 'utf8'),
    cifrador.final(),
  ]);
  return [VERSION, iv, cifrador.getAuthTag(), cifrado]
    .map((parte) =>
      typeof parte === 'string' ? parte : parte.toString('base64url'),
    )
    .join('.');
}

/** Lo inverso de `cifrar`. Lanza un error si el texto fue alterado, si la clave o el contexto no son los mismos. */
export function descifrar(
  guardado: string,
  clave: Buffer,
  contexto: string,
): string {
  const partes = guardado.split('.');
  if (partes.length !== 4 || partes[0] !== VERSION)
    throw new Error('Formato de texto cifrado desconocido');
  const [iv, tag, cifrado] = partes
    .slice(1)
    .map((parte) => Buffer.from(parte, 'base64url'));
  if (iv.length !== LARGO_IV || tag.length !== LARGO_TAG)
    throw new Error('Formato de texto cifrado desconocido');

  const descifrador = createDecipheriv(ALGORITMO, clave, iv, {
    authTagLength: LARGO_TAG,
  });
  descifrador.setAAD(Buffer.from(contexto, 'utf8'));
  descifrador.setAuthTag(tag);
  return Buffer.concat([
    descifrador.update(cifrado),
    descifrador.final(),
  ]).toString('utf8');
}
