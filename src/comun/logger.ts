import { ConsoleLogger, type ConsoleLoggerOptions } from '@nestjs/common';
import { correlationIdActual } from './correlacion.js';

/**
 * Campos que nunca se escriben en los logs, a cualquier profundidad (secretos y datos
 * personales). Ojo: se enmascaran claves de objetos; un texto suelto se escribe tal cual,
 * así que nunca se mete un secreto dentro del mensaje.
 */
export const CAMPOS_OCULTOS = [
  'password',
  'passwordHash',
  'authorization',
  'cookie',
  'x-api-key',
  'apiKey',
  'token',
  'telegramBotToken',
  'secreto',
  'telegramWebhookSecretoHash',
  'email',
  'telegramChatId',
  'hash',
  'secret',
  'set-cookie',
  'x-telegram-bot-api-secret-token',
];

/**
 * Limpia un texto libre antes de escribirlo (mensajes y pilas de errores ajenos, que `redact`
 * no toca): tokens de bots de Telegram, credenciales dentro de URLs, API keys `wk_` y correos.
 */
export function limpiarTexto(texto: string): string {
  return texto
    .replace(/\bbot\d+:[A-Za-z0-9_-]+/g, 'bot[OCULTO]')
    .replace(/\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g, '[TOKEN OCULTO]')
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi, '$1[OCULTO]@')
    .replace(/\bwk_[A-Za-z0-9_-]+/g, 'wk_[OCULTO]')
    .replace(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      '[CORREO OCULTO]',
    );
}

type OpcionesJson = Parameters<ConsoleLogger['getJsonLogObject']>[1];

/** ConsoleLogger de Nest que agrega el correlationId de la petición en curso a cada línea JSON. */
export class LoggerWanakin extends ConsoleLogger {
  protected override getJsonLogObject(message: unknown, options: OpcionesJson) {
    const linea = super.getJsonLogObject(message, options);
    const correlationId = correlationIdActual();
    return correlationId && linea.correlationId === undefined
      ? { ...linea, correlationId }
      : linea;
  }
}

/** El logger de la app: JSON en producción (Vercel lo recoge de stdout), texto legible en local. */
export function crearLogger(
  opciones: Partial<ConsoleLoggerOptions> = {},
): LoggerWanakin {
  const json = process.env.NODE_ENV === 'production';
  return new LoggerWanakin({
    json,
    // Los datos van como campos propios de la línea JSON, fáciles de buscar en Vercel.
    flattenParams: json,
    redact: CAMPOS_OCULTOS,
    ...opciones,
  });
}
