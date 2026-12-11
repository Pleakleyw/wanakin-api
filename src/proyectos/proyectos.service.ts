import { Injectable, Logger } from '@nestjs/common';
import { CifradoService, contextoTokenBot } from '../comun/cifrado.service.js';
import { ErrorApi } from '../comun/error-api.js';
import {
  armarPagina,
  type Pagina,
  type Paginacion,
} from '../comun/paginacion.js';
import type { ApiKey, Proyecto } from '../generated/prisma/client.js';
import { generarApiKey } from './api-key.js';
import type { ClaveCreadaDto, ClaveDto, ProyectoDto } from './proyectos.dto.js';
import { ProyectosRepositorio } from './proyectos.repositorio.js';
import {
  type CrearClave,
  type CrearProyecto,
  type DatosTelegram,
  type EditarProyecto,
  MAX_CLAVES_ACTIVAS,
  type Permiso,
} from './proyectos.schemas.js';

@Injectable()
export class ProyectosService {
  // Quién hizo qué, sin secretos: queda en los logs de Vercel.
  private readonly auditoria = new Logger('Auditoria');

  constructor(
    private readonly repositorio: ProyectosRepositorio,
    private readonly cifrado: CifradoService,
  ) {}

  async listar(pagina: Paginacion): Promise<Pagina<ProyectoDto>> {
    return armarPagina(
      await this.repositorio.listar(pagina),
      pagina.limite,
      aProyectoDto,
    );
  }

  async ver(id: string): Promise<ProyectoDto> {
    return aProyectoDto(await this.existente(id));
  }

  async crear(datos: CrearProyecto, usuarioId: string): Promise<ProyectoDto> {
    const proyecto = await this.repositorio.crear(datos);
    this.auditoria.log('Proyecto creado', {
      usuarioId,
      proyectoId: proyecto.id,
      slug: proyecto.slug,
    });
    return aProyectoDto(proyecto);
  }

  async editar(
    id: string,
    datos: EditarProyecto,
    usuarioId: string,
  ): Promise<ProyectoDto> {
    const proyecto = await this.repositorio.actualizar(id, datos);
    if (!proyecto) throw noExisteProyecto();
    this.auditoria.log('Proyecto editado', {
      usuarioId,
      proyectoId: id,
      campos: Object.keys(datos),
    });
    return aProyectoDto(proyecto);
  }

  /** Desactiva: el proyecto y su historial se conservan, pero deja de enviar. */
  async desactivar(id: string, usuarioId: string): Promise<void> {
    if (!(await this.repositorio.actualizar(id, { activo: false })))
      throw noExisteProyecto();
    this.auditoria.log('Proyecto desactivado', { usuarioId, proyectoId: id });
  }

  async guardarTelegram(
    id: string,
    { token, botUsuario }: DatosTelegram,
    usuarioId: string,
  ): Promise<ProyectoDto> {
    const proyecto = await this.repositorio.actualizar(id, {
      telegramBotToken: this.cifrado.cifrar(token, contextoTokenBot(id)),
      telegramBotUsuario: botUsuario,
      // Bot nuevo: el webhook se vuelve a registrar (paso 6).
      telegramWebhookSecretoHash: null,
    });
    if (!proyecto) throw noExisteProyecto();
    this.auditoria.log('Token de Telegram cambiado', {
      usuarioId,
      proyectoId: id,
      botUsuario,
    });
    return aProyectoDto(proyecto);
  }

  async listarClaves(
    proyectoId: string,
    pagina: Paginacion,
  ): Promise<Pagina<ClaveDto>> {
    await this.existente(proyectoId);
    return armarPagina(
      await this.repositorio.listarClaves(proyectoId, pagina),
      pagina.limite,
      aClaveDto,
    );
  }

  async crearClave(
    proyectoId: string,
    { nombre, permisos }: CrearClave,
    usuarioId: string,
  ): Promise<ClaveCreadaDto> {
    await this.existente(proyectoId);
    if (
      (await this.repositorio.contarClavesActivas(proyectoId)) >=
      MAX_CLAVES_ACTIVAS
    ) {
      throw new ErrorApi(
        422,
        'LIMITE_CLAVES',
        `El proyecto ya tiene ${MAX_CLAVES_ACTIVAS} API keys activas; revoca alguna antes de crear otra`,
      );
    }
    const { apiKey, prefijo, hash } = generarApiKey();
    const clave = await this.repositorio.crearClave({
      proyectoId,
      nombre,
      permisos,
      prefijo,
      hash,
    });
    this.auditoria.log('API key creada', {
      usuarioId,
      proyectoId,
      claveId: clave.id,
      prefijo,
      permisos,
    });
    return Object.assign(aClaveDto(clave), { apiKey });
  }

  async revocarClave(
    proyectoId: string,
    claveId: string,
    usuarioId: string,
  ): Promise<void> {
    const clave = await this.repositorio.buscarClave(proyectoId, claveId);
    if (!clave)
      throw new ErrorApi(
        404,
        'NO_ENCONTRADO',
        'Ese proyecto no tiene esa API key',
      );
    // Ya revocada (antes, o por otra petición al mismo tiempo): no hay nada que registrar.
    if (
      clave.revocadaEn ||
      !(await this.repositorio.revocarClave(proyectoId, claveId))
    )
      return;
    this.auditoria.log('API key revocada', {
      usuarioId,
      proyectoId,
      claveId,
      prefijo: clave.prefijo,
    });
  }

  private async existente(id: string): Promise<Proyecto> {
    const proyecto = await this.repositorio.buscar(id);
    if (!proyecto) throw noExisteProyecto();
    return proyecto;
  }
}

const noExisteProyecto = () =>
  new ErrorApi(404, 'NO_ENCONTRADO', 'No existe ese proyecto');

/** Lo que se muestra de un proyecto: nunca el token del bot (ni cifrado) ni el hash del webhook. */
function aProyectoDto(proyecto: Proyecto): ProyectoDto {
  return {
    id: proyecto.id,
    nombre: proyecto.nombre,
    slug: proyecto.slug,
    correoRemitente: proyecto.correoRemitente,
    correoNombreRemitente: proyecto.correoNombreRemitente,
    correoResponderA: proyecto.correoResponderA,
    limitePorMinuto: proyecto.limitePorMinuto,
    activo: proyecto.activo,
    telegram: {
      configurado: proyecto.telegramBotToken !== null,
      botUsuario: proyecto.telegramBotUsuario,
    },
    creadoEn: proyecto.creadoEn,
  };
}

/** Lo que se muestra de una API key: nunca el hash. */
function aClaveDto(clave: ApiKey): ClaveDto {
  return {
    id: clave.id,
    nombre: clave.nombre,
    prefijo: clave.prefijo,
    permisos: clave.permisos as Permiso[],
    activa: clave.revocadaEn === null,
    ultimoUso: clave.ultimoUso,
    revocadaEn: clave.revocadaEn,
    creadoEn: clave.creadoEn,
  };
}
