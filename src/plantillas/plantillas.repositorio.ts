import { Injectable } from '@nestjs/common';
import { ErrorApi } from '../comun/error-api.js';
import { argumentosPagina, type Paginacion } from '../comun/paginacion.js';
import { esUnicoRepetido } from '../comun/prisma-errores.js';
import type { Plantilla } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Textos = Pick<Plantilla, 'telegramTexto' | 'correoAsunto' | 'correoHtml'>;

@Injectable()
export class PlantillasRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  listar(proyectoId: string, pagina: Paginacion): Promise<Plantilla[]> {
    return this.prisma.plantilla.findMany({
      where: { proyectoId },
      ...argumentosPagina(pagina),
    });
  }

  buscar(proyectoId: string, clave: string): Promise<Plantilla | null> {
    return this.prisma.plantilla.findUnique({
      where: { proyectoId_clave: { proyectoId, clave } },
    });
  }

  async crear(
    proyectoId: string,
    datos: { clave: string } & Partial<Textos>,
  ): Promise<Plantilla> {
    try {
      return await this.prisma.plantilla.create({
        data: { ...datos, proyectoId },
      });
    } catch (error) {
      if (esUnicoRepetido(error))
        throw new ErrorApi(
          409,
          'YA_EXISTE',
          `Ya existe una plantilla con la clave "${datos.clave}"`,
        );
      throw error;
    }
  }

  /**
   * Edita con la fila bloqueada (SELECT ... FOR UPDATE): dos ediciones a la vez se ponen en fila,
   * así `revisar` siempre ve lo último y nadie deja la plantilla sin canales. null si no existe.
   */
  editar(
    proyectoId: string,
    clave: string,
    cambios: Partial<Textos>,
    revisar: (final: Textos) => void,
  ): Promise<Plantilla | null> {
    return this.prisma.$transaction(async (tx) => {
      const [fila] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM plantillas
        WHERE "proyectoId" = ${proyectoId}::uuid AND clave = ${clave}
        FOR UPDATE`;
      if (!fila) return null;
      const actual = await tx.plantilla.findUniqueOrThrow({
        where: { id: fila.id },
      });
      revisar({
        telegramTexto: actual.telegramTexto,
        correoAsunto: actual.correoAsunto,
        correoHtml: actual.correoHtml,
        ...cambios,
      });
      return tx.plantilla.update({ where: { id: fila.id }, data: cambios });
    });
  }

  async borrar(proyectoId: string, clave: string): Promise<boolean> {
    const { count } = await this.prisma.plantilla.deleteMany({
      where: { proyectoId, clave },
    });
    return count === 1;
  }
}
