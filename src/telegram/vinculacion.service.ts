import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { FORMATO_CODIGO } from '../contactos/codigo-vinculacion.js';
import { ErrorApi } from '../comun/error-api.js';
import { hashesIguales, sha256 } from '../comun/hash.js';
import { Limitador } from '../comun/limites/limitador.js';
import {
  type ProyectoBot,
  VinculacionRepositorio,
} from './vinculacion.repositorio.js';

/** Lo que el bot le contesta a la persona. */
export interface RespuestaBot {
  chatId: number;
  texto: string;
}

/** Intentos de código por minuto por chat, para que nadie adivine códigos. */
export const INTENTOS_POR_CHAT = 5;

// Para comparar algo aunque el proyecto no exista o no tenga webhook: misma demora en todos los casos.
const HASH_FALSO = sha256('wanakin:sin-webhook');

// Solo mensajes de texto de chats privados; lo demás se ignora.
const esquemaMensaje = z.object({
  message: z.object({
    text: z.string().max(4096),
    chat: z.object({
      id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      type: z.literal('private'),
    }),
  }),
});
const COMANDO_START = /^\/start(?:@\w+)?(?:\s+(\S+))?\s*$/;

/** Vincula el Telegram de un contacto cuando escribe `/start <codigo>` al bot del proyecto. */
@Injectable()
export class VinculacionService {
  private readonly auditoria = new Logger('Auditoria');

  constructor(
    private readonly repositorio: VinculacionRepositorio,
    private readonly limitador: Limitador,
  ) {}

  /** El webhook solo lo puede llamar Telegram: trae el secreto que le dimos al registrarlo. */
  async autenticarWebhook(
    proyectoId: string,
    secreto: string | undefined,
  ): Promise<ProyectoBot> {
    const proyecto = await this.repositorio.proyecto(proyectoId);
    const esperado = proyecto?.telegramWebhookSecretoHash ?? HASH_FALSO;
    const coincide = hashesIguales(sha256(secreto ?? ''), esperado);
    if (!proyecto?.telegramWebhookSecretoHash || !coincide)
      throw new ErrorApi(401, 'NO_AUTENTICADO', 'Secreto del webhook inválido');
    return proyecto;
  }

  /** null = no hay nada que contestar. Lo usan el webhook y el polling local. */
  async procesar(
    proyecto: Pick<ProyectoBot, 'id' | 'nombre' | 'activo'>,
    actualizacion: unknown,
  ): Promise<RespuestaBot | null> {
    const leido = esquemaMensaje.safeParse(actualizacion);
    if (!leido.success) return null;
    const { text, chat } = leido.data.message;
    const comando = COMANDO_START.exec(text.trim());
    if (!comando) return null;

    const responder = (texto: string): RespuestaBot => ({
      chatId: chat.id,
      texto,
    });
    if (!proyecto.activo)
      return responder('Este servicio de avisos no está activo.');
    const codigo = comando[1]?.toUpperCase();
    if (!codigo)
      return responder(
        `Hola. Para recibir avisos de ${proyecto.nombre}, abre el enlace que te dieron.`,
      );

    const { permitido } = await this.limitador.consumir(
      `tg:${proyecto.id}:${chat.id}`,
      INTENTOS_POR_CHAT,
      60,
      { respaldoEnMemoria: INTENTOS_POR_CHAT },
    );
    if (!permitido)
      return responder(
        'Demasiados intentos. Espera un minuto y vuelve a intentarlo.',
      );

    const resultado = FORMATO_CODIGO.test(codigo)
      ? await this.repositorio.canjear(
          proyecto.id,
          sha256(codigo),
          String(chat.id),
        )
      : 'invalido';
    if (resultado === 'vinculado') {
      // Sin chat_id ni el código: no hacen falta para auditar.
      this.auditoria.log('Telegram vinculado', { proyectoId: proyecto.id });
      return responder(`Listo, ya recibirás avisos de ${proyecto.nombre}.`);
    }
    if (resultado === 'chat_ocupado')
      return responder(
        `Este Telegram ya está vinculado a otro contacto de ${proyecto.nombre}.`,
      );
    return responder('El código no es válido o ya venció. Pide uno nuevo.');
  }
}
