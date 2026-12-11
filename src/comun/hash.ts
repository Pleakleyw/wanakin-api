import { createHash, timingSafeEqual } from 'node:crypto';

/** SHA-256 en base64url: para secretos con suficiente azar (API keys, códigos, secreto del webhook). */
export function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('base64url');
}

/** Compara dos hashes en tiempo constante. */
export function hashesIguales(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
