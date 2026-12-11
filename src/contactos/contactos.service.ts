import { Injectable, Logger } from '@nestjs/common';
import { ErrorApi } from '../comun/error-api.js';
import { sha256 } from '../comun/hash.js';
import {
  armarPagina,
  type Pagina,
  type Paginacion,
} from '../comun/paginacion.js';
import { esUnicoRepetido } from '../comun/prisma-errores.js';
import type { Contacto } from '../generated/prisma/client.js';
import { generarCodigo, MINUTOS_CODIGO } from './codigo-vinculacion.js';
import type { ContactoDto, VinculacionDto } from './contactos.dto.js';
import { ContactosRepositorio } from './contactos.repositorio.js';
import type { CrearContacto, EditarContacto } from './contactos.schemas.js';

@Injectable()
export class ContactosService {
  private readonly auditoria = new Logger('Auditoria');

  constructor(private readonly repositorio: ContactosRepositorio) {}

  async listar(
    proyectoId: string,
    pagina: Paginacion,
  ): Promise<Pagina<ContactoDto>> {
    return armarPagina(
      await this.repositorio.listar(proyectoId, pagina),
      pagina.limite,
      aContactoDto,
    );
  }

  async ver(proyectoId: string, alias: string): Promise<ContactoDto> {
    return aContactoDto(await this.existente(proyectoId, alias));
  }

  async crear(proyectoId: string, datos: CrearContacto): Promise<ContactoDto> {
    return aContactoDto(await this.repositorio.crear(proyectoId, datos));
  }

  async editar(
    proyectoId: string,
    alias: string,
    datos: EditarContacto,
  ): Promise<ContactoDto> {
    const contacto = await this.repositorio.actualizar(
      proyectoId,
      alias,
      datos,
    );
    if (!contacto) throw noExiste(alias);
    return aContactoDto(contacto);
  }

  async borrar(proyectoId: string, alias: string): Promise<void> {
    const id = await this.repositorio.borrar(proyectoId, alias);
    if (!id) throw noExiste(alias);
    this.auditoria.log('Contacto borrado', { proyectoId, contactoId: id });
  }

  async vincularTelegram(
    proyectoId: string,
    alias: string,
  ): Promise<VinculacionDto> {
    const contacto = await this.existente(proyectoId, alias);
    const bot = await this.repositorio.botDelProyecto(proyectoId);
    if (!bot)
      throw new ErrorApi(
        422,
        'PROYECTO_SIN_BOT',
        'El proyecto todavía no tiene bot de Telegram: el admin debe configurarlo en el panel',
      );

    const expiraEn = new Date(Date.now() + MINUTOS_CODIGO * 60_000);
    // 40 bits al azar: un choque es casi imposible, pero si pasa se genera otro.
    for (let intento = 1; ; intento++) {
      const codigo = generarCodigo();
      try {
        await this.repositorio.nuevoCodigo(
          contacto.id,
          sha256(codigo),
          expiraEn,
        );
        return {
          codigo,
          enlace: `https://t.me/${bot}?start=${codigo}`,
          expiraEn,
        };
      } catch (error) {
        if (!esUnicoRepetido(error) || intento === 3) throw error;
      }
    }
  }

  private async existente(
    proyectoId: string,
    alias: string,
  ): Promise<Contacto> {
    const contacto = await this.repositorio.buscar(proyectoId, alias);
    if (!contacto) throw noExiste(alias);
    return contacto;
  }
}

const noExiste = (alias: string) =>
  new ErrorApi(
    404,
    'NO_ENCONTRADO',
    // Un alias válido tiene hasta 60 caracteres: no se repite cualquier cosa en la respuesta.
    alias.length <= 60
      ? `No existe el contacto "${alias}"`
      : 'No existe ese contacto',
  );

function aContactoDto(contacto: Contacto): ContactoDto {
  return {
    alias: contacto.alias,
    nombre: contacto.nombre,
    email: contacto.email,
    // El chat_id nunca sale: basta con saber si está vinculado.
    telegram: {
      vinculado: contacto.telegramChatId !== null,
      vinculadoEn: contacto.vinculadoEn,
    },
    creadoEn: contacto.creadoEn,
  };
}
