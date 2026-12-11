import { Injectable } from '@nestjs/common';
import { ErrorApi } from '../comun/error-api.js';
import { esUnicoRepetido } from '../comun/prisma-errores.js';
import { argumentosPagina, type Paginacion } from '../comun/paginacion.js';
import type { Contacto, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Contactos de un proyecto. Todas las consultas van filtradas por proyecto y sin los borrados. */
@Injectable()
export class ContactosRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  listar(proyectoId: string, pagina: Paginacion): Promise<Contacto[]> {
    return this.prisma.contacto.findMany({
      where: { proyectoId, eliminadoEn: null },
      ...argumentosPagina(pagina),
    });
  }

  buscar(proyectoId: string, alias: string): Promise<Contacto | null> {
    return this.prisma.contacto.findFirst({
      where: { proyectoId, alias, eliminadoEn: null },
    });
  }

  async crear(
    proyectoId: string,
    datos: { alias: string; nombre: string; email?: string | null },
  ): Promise<Contacto> {
    try {
      return await this.prisma.contacto.create({
        data: { ...datos, proyectoId },
      });
    } catch (error) {
      if (esUnicoRepetido(error))
        throw new ErrorApi(
          409,
          'YA_EXISTE',
          `Ya existe un contacto con el alias "${datos.alias}"`,
        );
      throw error;
    }
  }

  /** null si no existe. */
  async actualizar(
    proyectoId: string,
    alias: string,
    datos: Prisma.ContactoUpdateManyMutationInput,
  ): Promise<Contacto | null> {
    const { count } = await this.prisma.contacto.updateMany({
      where: { proyectoId, alias, eliminadoEn: null },
      data: datos,
    });
    return count === 0 ? null : this.buscar(proyectoId, alias);
  }

  /**
   * Borrado lógico: el historial de avisos se conserva (apunta al id), pero se borran sus datos
   * personales y su chat de Telegram, y los códigos sin usar. El alias queda libre.
   */
  async borrar(proyectoId: string, alias: string): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const contacto = await tx.contacto.findFirst({
        where: { proyectoId, alias, eliminadoEn: null },
        select: { id: true },
      });
      if (!contacto) return null;
      await tx.contacto.update({
        where: { id: contacto.id },
        data: {
          eliminadoEn: new Date(),
          email: null,
          telegramChatId: null,
          vinculadoEn: null,
        },
      });
      await tx.codigoVinculacion.deleteMany({
        where: { contactoId: contacto.id, usadoEn: null },
      });
      return contacto.id;
    });
  }

  /** Usuario del bot del proyecto, o null si todavía no tiene bot. */
  async botDelProyecto(proyectoId: string): Promise<string | null> {
    const proyecto = await this.prisma.proyecto.findUnique({
      where: { id: proyectoId },
      select: { telegramBotToken: true, telegramBotUsuario: true },
    });
    return proyecto?.telegramBotToken ? proyecto.telegramBotUsuario : null;
  }

  /** Un código vivo por contacto: al pedir otro, los anteriores sin usar dejan de servir. */
  async nuevoCodigo(
    contactoId: string,
    hash: string,
    expiraEn: Date,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.codigoVinculacion.deleteMany({
        where: { contactoId, usadoEn: null },
      }),
      this.prisma.codigoVinculacion.create({
        data: { contactoId, codigo: hash, expiraEn },
      }),
    ]);
  }
}
