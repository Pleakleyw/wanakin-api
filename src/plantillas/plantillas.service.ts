import { Injectable } from '@nestjs/common';
import { ErrorApi } from '../comun/error-api.js';
import {
  armarPagina,
  type Pagina,
  type Paginacion,
} from '../comun/paginacion.js';
import type { Plantilla } from '../generated/prisma/client.js';
import { type Armado, armar, canalesDe, variablesDe } from './armado.js';
import type { PlantillaDto } from './plantillas.dto.js';
import { PlantillasRepositorio } from './plantillas.repositorio.js';
import {
  type CrearPlantilla,
  type EditarPlantilla,
  problemasDeCanales,
  type VistaPrevia,
} from './plantillas.schemas.js';

@Injectable()
export class PlantillasService {
  constructor(private readonly repositorio: PlantillasRepositorio) {}

  async listar(
    proyectoId: string,
    pagina: Paginacion,
  ): Promise<Pagina<PlantillaDto>> {
    return armarPagina(
      await this.repositorio.listar(proyectoId, pagina),
      pagina.limite,
      aPlantillaDto,
    );
  }

  async ver(proyectoId: string, clave: string): Promise<PlantillaDto> {
    return aPlantillaDto(await this.existente(proyectoId, clave));
  }

  async crear(
    proyectoId: string,
    datos: CrearPlantilla,
  ): Promise<PlantillaDto> {
    return aPlantillaDto(await this.repositorio.crear(proyectoId, datos));
  }

  async editar(
    proyectoId: string,
    clave: string,
    cambios: EditarPlantilla,
  ): Promise<PlantillaDto> {
    const plantilla = await this.repositorio.editar(
      proyectoId,
      clave,
      cambios,
      (final) => {
        const problemas = problemasDeCanales(final);
        if (problemas.length > 0)
          throw new ErrorApi(
            400,
            'DATOS_INVALIDOS',
            'Los datos enviados no son válidos',
            { problemas: problemas.map((p) => `${p.campo}: ${p.motivo}`) },
          );
      },
    );
    if (!plantilla) throw noExiste(clave);
    return aPlantillaDto(plantilla);
  }

  async borrar(proyectoId: string, clave: string): Promise<void> {
    if (!(await this.repositorio.borrar(proyectoId, clave)))
      throw noExiste(clave);
  }

  /** Arma la plantilla sin enviar nada: mismas reglas que un envío real. */
  async vistaPrevia(
    proyectoId: string,
    clave: string,
    { variables, canales }: VistaPrevia,
  ): Promise<Armado> {
    const plantilla = await this.existente(proyectoId, clave);
    return armar(plantilla, canales ?? canalesDe(plantilla), variables);
  }

  private async existente(
    proyectoId: string,
    clave: string,
  ): Promise<Plantilla> {
    const plantilla = await this.repositorio.buscar(proyectoId, clave);
    if (!plantilla) throw noExiste(clave);
    return plantilla;
  }
}

const noExiste = (clave: string) =>
  new ErrorApi(
    404,
    'NO_ENCONTRADO',
    clave.length <= 60
      ? `No existe la plantilla "${clave}"`
      : 'No existe esa plantilla',
  );

function aPlantillaDto(plantilla: Plantilla): PlantillaDto {
  return {
    clave: plantilla.clave,
    telegramTexto: plantilla.telegramTexto,
    correoAsunto: plantilla.correoAsunto,
    correoHtml: plantilla.correoHtml,
    canales: canalesDe(plantilla),
    variables: variablesDe(
      plantilla.telegramTexto,
      plantilla.correoAsunto,
      plantilla.correoHtml,
    ),
    creadoEn: plantilla.creadoEn,
    actualizadoEn: plantilla.actualizadoEn,
  };
}
