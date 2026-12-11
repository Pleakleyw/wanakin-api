import { Module } from '@nestjs/common';
import { LimitesModule } from '../comun/limites/limites.module.js';
import { TelegramApi, TelegramApiHttp } from './telegram-api.js';
import { VinculacionRepositorio } from './vinculacion.repositorio.js';
import { VinculacionService } from './vinculacion.service.js';
import { WebhookController } from './webhook.controller.js';

@Module({
  imports: [LimitesModule],
  controllers: [WebhookController],
  providers: [
    { provide: TelegramApi, useClass: TelegramApiHttp },
    VinculacionRepositorio,
    VinculacionService,
  ],
  exports: [TelegramApi, VinculacionService],
})
export class TelegramModule {}
