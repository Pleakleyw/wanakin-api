import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UsuarioPanel } from './usuario.js';

const CAMPOS_PUBLICOS = {
  id: true,
  email: true,
  nombre: true,
  rol: true,
} as const;

/** Único lugar de la app donde se lee el hash de la contraseña. */
@Injectable()
export class UsuariosRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  /** Para el login: el usuario activo con su hash, o null. */
  async buscarCredenciales(
    email: string,
  ): Promise<{ usuario: UsuarioPanel; passwordHash: string } | null> {
    const fila = await this.prisma.usuario.findFirst({
      where: { email, activo: true },
      select: { ...CAMPOS_PUBLICOS, passwordHash: true },
    });
    if (!fila) return null;
    const { passwordHash, ...usuario } = fila;
    return { usuario, passwordHash };
  }

  /** En cada petición autenticada: el usuario si sigue existiendo y activo, o null. */
  buscarActivoPorId(id: string): Promise<UsuarioPanel | null> {
    return this.prisma.usuario.findFirst({
      where: { id, activo: true },
      select: CAMPOS_PUBLICOS,
    });
  }

  async cambiarHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.usuario.update({ where: { id }, data: { passwordHash } });
  }
}
