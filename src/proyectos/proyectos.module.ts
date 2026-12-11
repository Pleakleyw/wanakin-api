import { Module } from '@nestjs/common';
import { CifradoService } from '../comun/cifrado.service.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { ProyectosController } from './proyectos.controller.js';
import { ProyectosRepositorio } from './proyectos.repositorio.js';
import { ProyectosService } from './proyectos.service.js';

@Module({
  imports: [TelegramModule],
  controllers: [ProyectosController],
  providers: [ProyectosRepositorio, ProyectosService, CifradoService],
  exports: [CifradoService],
})
export class ProyectosModule {}
