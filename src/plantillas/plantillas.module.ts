import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LimitesModule } from '../comun/limites/limites.module.js';
import { PermisosGuard } from '../v1/permisos.guard.js';
import { PlantillasController } from './plantillas.controller.js';
import { PlantillasRepositorio } from './plantillas.repositorio.js';
import { PlantillasService } from './plantillas.service.js';

@Module({
  imports: [AuthModule, LimitesModule],
  controllers: [PlantillasController],
  providers: [PlantillasRepositorio, PlantillasService, PermisosGuard],
  exports: [PlantillasService],
})
export class PlantillasModule {}
