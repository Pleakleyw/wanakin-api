import { PasswordHasher } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import type { UsuarioPanel } from './usuario.js';
import { UsuariosRepositorio } from './usuarios.repositorio.js';

/** Correo en la forma en que se guarda (la base exige minúsculas). */
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class CredencialesService {
  constructor(
    private readonly usuarios: UsuariosRepositorio,
    private readonly hasher: PasswordHasher,
  ) {}

  /**
   * El usuario si el correo y la contraseña son correctos y está activo; si no, null.
   * Siempre verifica un hash (uno falso si el correo no existe): el tiempo de respuesta
   * no revela qué correos están registrados.
   */
  async verificar(
    email: string,
    password: string,
  ): Promise<UsuarioPanel | null> {
    const encontrado = await this.usuarios.buscarCredenciales(
      normalizarEmail(email),
    );
    const valida = await this.hasher.verify(password, encontrado?.passwordHash);
    if (!valida || !encontrado) return null;

    // Si cambian los parámetros de scrypt, el hash se actualiza en el siguiente login.
    if (this.hasher.needsRehash(encontrado.passwordHash)) {
      await this.usuarios.cambiarHash(
        encontrado.usuario.id,
        await this.hasher.hash(password),
      );
    }
    return encontrado.usuario;
  }
}
