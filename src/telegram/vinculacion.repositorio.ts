import { Injectable } from '@nestjs/common';
import { esUnicoRepetido } from '../comun/prisma-errores.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ProyectoBot {
  id: string;
  nombre: string;
  activo: boolean;
  telegramWebhookSecretoHash: string | null;
}

export type ResultadoCanje = 'vinculado' | 'invalido' | 'chat_ocupado';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ChatOcupado extends Error {}

@Injectable()
export class VinculacionRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async proyecto(id: string): Promise<ProyectoBot | null> {
    if (!UUID.test(id)) return null;
    return this.prisma.proyecto.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        activo: true,
        telegramWebhookSecretoHash: true,
      },
    });
  }

  /**
   * Canjea un código en una transacción: lo marca usado (solo si sigue vivo y es de un contacto
   * activo de este proyecto) y guarda el chat en el contacto. Si ese chat ya es de otro contacto,
   * se deshace todo y el código sigue sirviendo.
   */
  async canjear(
    proyectoId: string,
    hashCodigo: string,
    chatId: string,
  ): Promise<ResultadoCanje> {
    const ahora = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const codigo = await tx.codigoVinculacion.findFirst({
          where: {
            codigo: hashCodigo,
            usadoEn: null,
            expiraEn: { gt: ahora },
            contacto: { proyectoId, eliminadoEn: null },
          },
          select: { id: true, contactoId: true },
        });
        if (!codigo) return 'invalido';
        // Si dos mensajes llegan a la vez con el mismo código, solo uno lo canjea.
        const { count } = await tx.codigoVinculacion.updateMany({
          where: { id: codigo.id, usadoEn: null },
          data: { usadoEn: ahora },
        });
        if (count === 0) return 'invalido';
        try {
          // Revisa otra vez que no lo hayan borrado mientras tanto.
          const { count: vinculados } = await tx.contacto.updateMany({
            where: { id: codigo.contactoId, eliminadoEn: null },
            data: { telegramChatId: chatId, vinculadoEn: ahora },
          });
          if (vinculados === 0) return 'invalido';
        } catch (error) {
          if (esUnicoRepetido(error)) throw new ChatOcupado();
          throw error;
        }
        return 'vinculado';
      });
    } catch (error) {
      if (error instanceof ChatOcupado) return 'chat_ocupado';
      throw error;
    }
  }
}
