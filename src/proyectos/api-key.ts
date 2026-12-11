import { createHash, randomBytes } from 'node:crypto';

/**
 * Una API key nueva, con el formato del ApiKeyProvider de @nestjs/authentication:
 * `wk_<id de 16 hex>_<secreto de 256 bits en base64url>`.
 * Se guarda solo `prefijo` ("wk_<id>", la parte visible) y el SHA-256 de la clave completa:
 * con 256 bits al azar, un hash rápido basta (no se puede adivinar por fuerza bruta).
 */
export function generarApiKey(): {
  apiKey: string;
  prefijo: string;
  hash: string;
} {
  const prefijo = `wk_${randomBytes(8).toString('hex')}`;
  const apiKey = `${prefijo}_${randomBytes(32).toString('base64url')}`;
  return { apiKey, prefijo, hash: hashApiKey(apiKey) };
}

export function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('base64url');
}
