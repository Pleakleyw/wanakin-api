import { randomInt } from 'node:crypto';

/** Sin I, O, 0 ni 1, que se confunden al leerlos: 32 símbolos, 8 caracteres = 40 bits. */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const FORMATO_CODIGO = /^[A-HJ-NP-Z2-9]{8}$/;
export const MINUTOS_CODIGO = 15;

/** Código de vinculación con un generador criptográfico. En la base solo se guarda su SHA-256. */
export function generarCodigo(): string {
  let codigo = '';
  for (let i = 0; i < 8; i++) codigo += ALFABETO[randomInt(ALFABETO.length)];
  return codigo;
}
