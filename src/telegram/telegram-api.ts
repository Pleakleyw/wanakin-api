import { Injectable } from '@nestjs/common';

/** Lo que nos importa de un "update" de Telegram (solo mensajes). */
export interface ActualizacionTelegram {
  update_id: number;
  message?: {
    text?: string;
    chat?: { id?: number; type?: string };
  };
}

/**
 * Error al hablar con Telegram. `rechazado` = Telegram respondió que no (token malo, datos malos);
 * si es false, Telegram no respondió a tiempo o falló de su lado.
 * El mensaje nunca lleva el token (va en la URL de la llamada).
 */
export class ErrorTelegram extends Error {
  constructor(
    mensaje: string,
    readonly rechazado: boolean,
  ) {
    super(mensaje);
    this.name = 'ErrorTelegram';
  }
}

/** Las llamadas a la API de bots de Telegram que usa Wanakin. En las pruebas se reemplaza. */
export abstract class TelegramApi {
  /** Datos del bot dueño del token; sirve para confirmar que el token es bueno. */
  abstract getMe(token: string): Promise<{ username: string }>;
  abstract setWebhook(
    token: string,
    opciones: { url: string; secreto: string },
  ): Promise<void>;
  abstract sendMessage(
    token: string,
    chatId: number,
    texto: string,
  ): Promise<void>;
  /** Long polling (solo para desarrollo local, donde no hay URL pública para el webhook). */
  abstract getUpdates(
    token: string,
    opciones: { offset?: number; esperaSeg: number },
  ): Promise<ActualizacionTelegram[]>;
}

const ESPERA_NORMAL_MS = 5_000;

@Injectable()
export class TelegramApiHttp extends TelegramApi {
  async getMe(token: string): Promise<{ username: string }> {
    const bot = await this.llamar<{ username?: string }>(token, 'getMe', {});
    if (!bot.username)
      throw new ErrorTelegram('Telegram no devolvió el usuario del bot', false);
    return { username: bot.username };
  }

  async setWebhook(
    token: string,
    { url, secreto }: { url: string; secreto: string },
  ): Promise<void> {
    await this.llamar(token, 'setWebhook', {
      url,
      secret_token: secreto,
      allowed_updates: ['message'],
      drop_pending_updates: true,
    });
  }

  async sendMessage(
    token: string,
    chatId: number,
    texto: string,
  ): Promise<void> {
    await this.llamar(token, 'sendMessage', { chat_id: chatId, text: texto });
  }

  getUpdates(
    token: string,
    { offset, esperaSeg }: { offset?: number; esperaSeg: number },
  ): Promise<ActualizacionTelegram[]> {
    return this.llamar(
      token,
      'getUpdates',
      { offset, timeout: esperaSeg, allowed_updates: ['message'] },
      // Telegram sostiene la petición hasta esperaSeg: el tope debe ser mayor.
      (esperaSeg + 5) * 1_000,
    );
  }

  private async llamar<T>(
    token: string,
    metodo: string,
    cuerpo: object,
    esperaMs = ESPERA_NORMAL_MS,
  ): Promise<T> {
    let respuesta: Response;
    try {
      respuesta = await fetch(
        `https://api.telegram.org/bot${token}/${metodo}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
          signal: AbortSignal.timeout(esperaMs),
        },
      );
    } catch {
      // El error de fetch podría traer la URL (con el token): no se reenvía.
      throw new ErrorTelegram(`Telegram no respondió a ${metodo}`, false);
    }
    const datos = (await respuesta.json().catch(() => null)) as {
      ok?: boolean;
      result?: T;
      description?: string;
    } | null;
    if (respuesta.ok && datos?.ok) return datos.result as T;
    const motivo = (datos?.description ?? `HTTP ${respuesta.status}`).slice(
      0,
      200,
    );
    // 4xx = Telegram dice que no (token inválido, URL mala); 5xx = problema de Telegram.
    throw new ErrorTelegram(
      `Telegram rechazó ${metodo}: ${motivo}`,
      respuesta.status >= 400 &&
        respuesta.status < 500 &&
        respuesta.status !== 429,
    );
  }
}
