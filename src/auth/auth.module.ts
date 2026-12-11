import { Module } from '@nestjs/common';
import { LimitesModule } from '../comun/limites/limites.module.js';
import { ApiKeyProyecto } from './api-key-proyecto.provider.js';
import { AuthController } from './auth.controller.js';
import { ClavesRepositorio } from './claves.repositorio.js';
import { CredencialesService } from './credenciales.service.js';
import { JwtPanel } from './jwt-panel.provider.js';
import { UsuariosRepositorio } from './usuarios.repositorio.js';

@Module({
  imports: [LimitesModule],
  controllers: [AuthController],
  providers: [
    UsuariosRepositorio,
    CredencialesService,
    JwtPanel,
    ClavesRepositorio,
    ApiKeyProyecto,
  ],
  exports: [ApiKeyProyecto, ClavesRepositorio],
})
export class AuthModule {}
