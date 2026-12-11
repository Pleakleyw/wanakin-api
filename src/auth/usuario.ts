import type { Rol } from '../generated/prisma/client.js';

/** El usuario del panel tal como lo ve el resto de la app: nunca lleva el hash de la contraseña. */
export interface UsuarioPanel {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
}

// Le dice a @nestjs/authentication qué es un usuario y que no hay refresh tokens:
// @CurrentUser(), AuthenticationContext y TokenService.issue() quedan bien tipados.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UsuarioPanel;
    refreshTokens: false;
  }
}
