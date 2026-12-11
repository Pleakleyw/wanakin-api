import { CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { ClienteProyecto } from '../auth/usuario.js';
import {
  esquemaPaginacion,
  type Pagina,
  type Paginacion,
} from '../comun/paginacion.js';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';
import { RequierePermiso } from '../v1/permiso-requerido.js';
import { ZonaV1 } from '../v1/zona-v1.js';
import type { Armado } from './armado.js';
import {
  PaginaPlantillasDto,
  PlantillaDto,
  VistaPreviaDto,
} from './plantillas.dto.js';
import {
  type CrearPlantilla,
  type EditarPlantilla,
  esquemaCrearPlantilla,
  esquemaEditarPlantilla,
  esquemaVistaPrevia,
  type VistaPrevia,
} from './plantillas.schemas.js';
import { PlantillasService } from './plantillas.service.js';

const NO_EXISTE = ApiNotFoundResponse({
  description: 'No existe esa plantilla en tu proyecto (NO_ENCONTRADO)',
  type: RespuestaErrorDto,
});
const DATOS_MALOS = ApiBadRequestResponse({
  description:
    'Datos inválidos o la plantilla quedaría sin canales (DATOS_INVALIDOS)',
  type: RespuestaErrorDto,
});

@ApiTags('v1: plantillas')
@ZonaV1()
@Controller('v1/plantillas')
export class PlantillasController {
  constructor(private readonly plantillas: PlantillasService) {}

  @Get()
  @RequierePermiso('plantillas:leer')
  @ApiOperation({ summary: 'Listar plantillas (más nuevas primero)' })
  @ApiQuery({
    name: 'limite',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'El siguienteCursor de la página anterior',
  })
  @ApiOkResponse({ type: PaginaPlantillasDto })
  listar(
    @CurrentUser() cliente: ClienteProyecto,
    @Query({ schema: esquemaPaginacion }) pagina: Paginacion,
  ): Promise<Pagina<PlantillaDto>> {
    return this.plantillas.listar(cliente.proyecto.id, pagina);
  }

  @Post()
  @RequierePermiso('plantillas:escribir')
  @ApiOperation({
    summary: 'Crear plantilla',
    description:
      'Al menos un canal: telegramTexto, o correoAsunto + correoHtml (o los dos). Variables con {nombre}; sus valores se escapan al armar. Las variables que van en enlaces deben llamarse enlace... o url... y ser https.',
  })
  @ApiCreatedResponse({ type: PlantillaDto })
  @ApiConflictResponse({
    description: 'Ya hay una plantilla con esa clave (YA_EXISTE)',
    type: RespuestaErrorDto,
  })
  @DATOS_MALOS
  crear(
    @CurrentUser() cliente: ClienteProyecto,
    @Body({ schema: esquemaCrearPlantilla }) datos: CrearPlantilla,
  ): Promise<PlantillaDto> {
    return this.plantillas.crear(cliente.proyecto.id, datos);
  }

  @Get(':clave')
  @RequierePermiso('plantillas:leer')
  @ApiOperation({ summary: 'Ver plantilla' })
  @ApiOkResponse({ type: PlantillaDto })
  @NO_EXISTE
  ver(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('clave') clave: string,
  ): Promise<PlantillaDto> {
    return this.plantillas.ver(cliente.proyecto.id, clave);
  }

  @Patch(':clave')
  @RequierePermiso('plantillas:escribir')
  @ApiOperation({
    summary: 'Editar (null quita un canal; la clave no cambia)',
  })
  @ApiOkResponse({ type: PlantillaDto })
  @NO_EXISTE
  @DATOS_MALOS
  editar(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('clave') clave: string,
    @Body({ schema: esquemaEditarPlantilla }) cambios: EditarPlantilla,
  ): Promise<PlantillaDto> {
    return this.plantillas.editar(cliente.proyecto.id, clave, cambios);
  }

  @Delete(':clave')
  @HttpCode(204)
  @RequierePermiso('plantillas:escribir')
  @ApiOperation({
    summary: 'Borrar plantilla (los avisos ya enviados se conservan)',
  })
  @ApiNoContentResponse({ description: 'Borrada' })
  @NO_EXISTE
  async borrar(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('clave') clave: string,
  ): Promise<void> {
    await this.plantillas.borrar(cliente.proyecto.id, clave);
  }

  @Post(':clave/vista-previa')
  @HttpCode(200)
  @RequierePermiso('plantillas:leer')
  @ApiOperation({
    summary: 'Ver cómo queda armada, sin enviar nada',
    description:
      'Aplica las mismas reglas que un envío: variables que faltan, enlaces https y largo de Telegram. Sin "canales", arma todos los que tenga la plantilla.',
  })
  @ApiOkResponse({ type: VistaPreviaDto })
  @NO_EXISTE
  @DATOS_MALOS
  @ApiUnprocessableEntityResponse({
    description:
      'Falta una variable (VARIABLE_FALTANTE), un enlace no es https (ENLACE_INVALIDO), la plantilla no tiene ese canal (PLANTILLA_SIN_CANAL) o el mensaje de Telegram pasa de 4096 caracteres (MENSAJE_DEMASIADO_LARGO)',
    type: RespuestaErrorDto,
  })
  vistaPrevia(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('clave') clave: string,
    @Body({ schema: esquemaVistaPrevia }) datos: VistaPrevia,
  ): Promise<Armado> {
    return this.plantillas.vistaPrevia(cliente.proyecto.id, clave, datos);
  }
}
