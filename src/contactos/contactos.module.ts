import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LimitesModule } from '../comun/limites/limites.module.js';
import { PermisosGuard } from '../v1/permisos.guard.js';
import { ContactosController } from './contactos.controller.js';
import { ContactosRepositorio } from './contactos.repositorio.js';
import { ContactosService } from './contactos.service.js';

@Module({
  imports: [AuthModule, LimitesModule],
  controllers: [ContactosController],
  providers: [ContactosRepositorio, ContactosService, PermisosGuard],
})
export class ContactosModule {}
