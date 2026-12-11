import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import type { UsuarioPanel } from './usuario.js';
import { UsuariosRepositorio } from './usuarios.repositorio.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `Authorization: Bearer <jwt>` del panel. Verifica firma, vencimiento, issuer y audience
 * con las opciones del módulo, y luego carga el usuario de la base en CADA petición:
 * si lo desactivaron o ya no existe, el mismo token deja de servir al instante.
 */
@Injectable()
export class JwtPanel extends JwtBearerProvider<UsuarioPanel> {
  constructor(
    private readonly usuarios: UsuariosRepositorio,
    registro: AuthenticationRegistry,
  ) {
    super();
    registro.registerProvider(this, { order: 1 });
  }

  protected validate({ sub }: JwtClaims): Promise<UsuarioPanel | null> | null {
    // La columna es uuid: un sub con otra forma sería un 500 de la base en vez de un 401.
    return sub && UUID.test(sub) ? this.usuarios.buscarActivoPorId(sub) : null;
  }
}
