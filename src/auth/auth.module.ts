import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { CredencialesService } from './credenciales.service.js';
import { JwtPanel } from './jwt-panel.provider.js';
import { UsuariosRepositorio } from './usuarios.repositorio.js';

@Module({
  controllers: [AuthController],
  providers: [UsuariosRepositorio, CredencialesService, JwtPanel],
})
export class AuthModule {}
