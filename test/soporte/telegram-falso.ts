import {
  type ActualizacionTelegram,
  ErrorTelegram,
  TelegramApi,
} from '../../src/telegram/telegram-api.js';

/** Telegram simulado: anota lo que se le pide y se puede poner a fallar. */
export class TelegramFalso extends TelegramApi {
  usuarioBot = 'WanaStreetAvisosBot';
  /** 'rechaza' = token malo; 'caido' = Telegram no responde. */
  modo: 'normal' | 'rechaza' | 'caido' = 'normal';
  readonly webhooks: { token: string; url: string; secreto: string }[] = [];
  readonly mensajes: { token: string; chatId: number; texto: string }[] = [];

  getMe(): Promise<{ username: string }> {
    if (this.modo === 'rechaza')
      return Promise.reject(
        new ErrorTelegram('Telegram rechazó getMe: Unauthorized', true),
      );
    if (this.modo === 'caido')
      return Promise.reject(
        new ErrorTelegram('Telegram no respondió a getMe', false),
      );
    return Promise.resolve({ username: this.usuarioBot });
  }

  setWebhook(
    token: string,
    opciones: { url: string; secreto: string },
  ): Promise<void> {
    this.webhooks.push({ token, ...opciones });
    return Promise.resolve();
  }

  sendMessage(token: string, chatId: number, texto: string): Promise<void> {
    this.mensajes.push({ token, chatId, texto });
    return Promise.resolve();
  }

  getUpdates(): Promise<ActualizacionTelegram[]> {
    return Promise.resolve([]);
  }
}
