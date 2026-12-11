import { Module } from '@nestjs/common';
import { CifradoService } from '../comun/cifrado.service.js';
import { ProyectosController } from './proyectos.controller.js';
import { ProyectosRepositorio } from './proyectos.repositorio.js';
import { ProyectosService } from './proyectos.service.js';

@Module({
  controllers: [ProyectosController],
  providers: [ProyectosRepositorio, ProyectosService, CifradoService],
  exports: [CifradoService],
})
export class ProyectosModule {}
