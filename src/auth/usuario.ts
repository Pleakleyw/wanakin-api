import type { Rol } from '../generated/prisma/client.js';

/** El usuario del panel tal como lo ve el resto de la app: nunca lleva el hash de la contraseña. */
export interface UsuarioPanel {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
}

/** Quien llama a /v1 con una API key: su proyecto y la clave que usó (nunca el hash). */
export interface ClienteProyecto {
  tipo: 'proyecto';
  proyecto: {
    id: string;
    slug: string;
    nombre: string;
    activo: boolean;
    limitePorMinuto: number;
  };
  clave: { id: string; prefijo: string; permisos: string[] };
}

export const esClienteProyecto = (
  usuario: unknown,
): usuario is ClienteProyecto =>
  typeof usuario === 'object' &&
  usuario !== null &&
  (usuario as { tipo?: unknown }).tipo === 'proyecto';

// Le dice a @nestjs/authentication quién puede estar autenticado y que no hay refresh tokens:
// @CurrentUser(), AuthenticationContext y TokenService.issue() quedan bien tipados.
// Cada zona restringe sus proveedores (@Authenticate({ providers })), así que en /panel siempre
// llega un UsuarioPanel y en /v1 siempre un ClienteProyecto.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UsuarioPanel | ClienteProyecto;
    refreshTokens: false;
  }
}
