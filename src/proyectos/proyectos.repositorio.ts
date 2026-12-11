import { Injectable } from '@nestjs/common';
import { ErrorApi } from '../comun/error-api.js';
import { argumentosPagina, type Paginacion } from '../comun/paginacion.js';
import type { ApiKey, Prisma, Proyecto } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Permiso } from './proyectos.schemas.js';

/** Consultas de proyectos y sus API keys. Devuelve filas: el servicio decide qué se muestra. */
@Injectable()
export class ProyectosRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  listar(pagina: Paginacion): Promise<Proyecto[]> {
    return this.prisma.proyecto.findMany(argumentosPagina(pagina));
  }

  buscar(id: string): Promise<Proyecto | null> {
    return this.prisma.proyecto.findUnique({ where: { id } });
  }

  async crear(datos: Prisma.ProyectoCreateInput): Promise<Proyecto> {
    try {
      return await this.prisma.proyecto.create({ data: datos });
    } catch (error) {
      if (esUnicoRepetido(error))
        throw new ErrorApi(
          409,
          'YA_EXISTE',
          `Ya existe un proyecto con el slug "${datos.slug}"`,
        );
      throw error;
    }
  }

  /** null si el proyecto no existe. */
  async actualizar(
    id: string,
    datos: Prisma.ProyectoUpdateInput,
  ): Promise<Proyecto | null> {
    const { count } = await this.prisma.proyecto.updateMany({
      where: { id },
      data: datos,
    });
    return count === 0 ? null : this.buscar(id);
  }

  listarClaves(proyectoId: string, pagina: Paginacion): Promise<ApiKey[]> {
    return this.prisma.apiKey.findMany({
      where: { proyectoId },
      ...argumentosPagina(pagina),
    });
  }

  contarClavesActivas(proyectoId: string): Promise<number> {
    return this.prisma.apiKey.count({
      where: { proyectoId, revocadaEn: null },
    });
  }

  crearClave(datos: {
    proyectoId: string;
    nombre: string;
    permisos: Permiso[];
    prefijo: string;
    hash: string;
  }): Promise<ApiKey> {
    return this.prisma.apiKey.create({ data: datos });
  }

  buscarClave(proyectoId: string, claveId: string): Promise<ApiKey | null> {
    return this.prisma.apiKey.findFirst({ where: { id: claveId, proyectoId } });
  }

  /** Revoca solo si no estaba revocada: una segunda revocación no cambia la fecha original. */
  async revocarClave(proyectoId: string, claveId: string): Promise<boolean> {
    const { count } = await this.prisma.apiKey.updateMany({
      where: { id: claveId, proyectoId, revocadaEn: null },
      data: { revocadaEn: new Date() },
    });
    return count > 0;
  }
}

function esUnicoRepetido(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
