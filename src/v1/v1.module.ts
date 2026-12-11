import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LimitesModule } from '../comun/limites/limites.module.js';
import { PermisosGuard } from './permisos.guard.js';
import { V1Controller } from './v1.controller.js';

@Module({
  imports: [AuthModule, LimitesModule],
  controllers: [V1Controller],
  providers: [PermisosGuard],
})
export class V1Module {}
