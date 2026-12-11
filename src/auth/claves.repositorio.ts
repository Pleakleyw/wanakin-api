import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ClienteProyecto } from './usuario.js';

/** Consultas de API keys que hace la autenticación de /v1. */
@Injectable()
export class ClavesRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  /** La clave sin revocar con ese prefijo, con su proyecto, en una sola consulta; o null. */
  async buscarActiva(
    prefijo: string,
  ): Promise<{ hash: string; cliente: ClienteProyecto } | null> {
    const fila = await this.prisma.apiKey.findFirst({
      where: { prefijo, revocadaEn: null },
      select: {
        id: true,
        prefijo: true,
        permisos: true,
        hash: true,
        proyecto: {
          select: {
            id: true,
            slug: true,
            nombre: true,
            activo: true,
            limitePorMinuto: true,
          },
        },
      },
    });
    if (!fila) return null;
    return {
      hash: fila.hash,
      cliente: {
        tipo: 'proyecto',
        proyecto: fila.proyecto,
        clave: { id: fila.id, prefijo: fila.prefijo, permisos: fila.permisos },
      },
    };
  }

  /** Marca el uso como mucho una vez por minuto, para no escribir en la base en cada petición. */
  async marcarUso(claveId: string, ahora = new Date()): Promise<void> {
    const haceUnMinuto = new Date(ahora.getTime() - 60_000);
    await this.prisma.apiKey.updateMany({
      where: {
        id: claveId,
        OR: [{ ultimoUso: null }, { ultimoUso: { lt: haceUnMinuto } }],
      },
      data: { ultimoUso: ahora },
    });
  }
}
