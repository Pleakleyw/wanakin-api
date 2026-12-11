import { Public } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { VinculacionService } from './vinculacion.service.js';

/**
 * Lo llama Telegram cada vez que alguien le escribe al bot de un proyecto. No sale en Swagger:
 * solo Telegram tiene el secreto. Responde siempre 200 a Telegram (si no, reintenta), salvo 401
 * cuando el secreto no coincide.
 */
@ApiExcludeController()
@Public()
@Controller('telegram/webhook')
export class WebhookController {
  constructor(private readonly vinculacion: VinculacionService) {}

  @Post(':proyectoId')
  @HttpCode(200)
  async recibir(
    @Param('proyectoId') proyectoId: string,
    @Headers('x-telegram-bot-api-secret-token') secreto: string | undefined,
    @Body() actualizacion: unknown,
  ): Promise<object> {
    const proyecto = await this.vinculacion.autenticarWebhook(
      proyectoId,
      secreto,
    );
    const respuesta = await this.vinculacion.procesar(proyecto, actualizacion);
    // Respuesta directa: Telegram envía el mensaje por nosotros, sin otra llamada ni descifrar el token.
    // Texto plano (sin parse_mode), así un nombre como "A & B <Shop>" se ve tal cual.
    return respuesta
      ? {
          method: 'sendMessage',
          chat_id: respuesta.chatId,
          text: respuesta.texto,
        }
      : {};
  }
}
