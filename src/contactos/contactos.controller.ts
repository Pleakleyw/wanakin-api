import { CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
import {
  ContactoDto,
  PaginaContactosDto,
  VinculacionDto,
} from './contactos.dto.js';
import {
  type CrearContacto,
  type EditarContacto,
  esquemaCrearContacto,
  esquemaEditarContacto,
} from './contactos.schemas.js';
import { ContactosService } from './contactos.service.js';

const NO_EXISTE = ApiNotFoundResponse({
  description: 'No existe ese contacto en tu proyecto (NO_ENCONTRADO)',
  type: RespuestaErrorDto,
});
const DATOS_MALOS = ApiBadRequestResponse({
  description: 'Datos inválidos (DATOS_INVALIDOS)',
  type: RespuestaErrorDto,
});

@ApiTags('v1: contactos')
@ZonaV1()
@Controller('v1/contactos')
export class ContactosController {
  constructor(private readonly contactos: ContactosService) {}

  @Get()
  @RequierePermiso('contactos:leer')
  @ApiOperation({ summary: 'Listar contactos (más nuevos primero)' })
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
  @ApiOkResponse({ type: PaginaContactosDto })
  listar(
    @CurrentUser() cliente: ClienteProyecto,
    @Query({ schema: esquemaPaginacion }) pagina: Paginacion,
  ): Promise<Pagina<ContactoDto>> {
    return this.contactos.listar(cliente.proyecto.id, pagina);
  }

  @Post()
  @RequierePermiso('contactos:escribir')
  @ApiOperation({ summary: 'Crear contacto' })
  @ApiCreatedResponse({ type: ContactoDto })
  @ApiConflictResponse({
    description: 'Ya hay un contacto con ese alias (YA_EXISTE)',
    type: RespuestaErrorDto,
  })
  @DATOS_MALOS
  crear(
    @CurrentUser() cliente: ClienteProyecto,
    @Body({ schema: esquemaCrearContacto }) datos: CrearContacto,
  ): Promise<ContactoDto> {
    return this.contactos.crear(cliente.proyecto.id, datos);
  }

  @Get(':alias')
  @RequierePermiso('contactos:leer')
  @ApiOperation({ summary: 'Ver contacto (y si ya está vinculado a Telegram)' })
  @ApiOkResponse({ type: ContactoDto })
  @NO_EXISTE
  ver(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('alias') alias: string,
  ): Promise<ContactoDto> {
    return this.contactos.ver(cliente.proyecto.id, alias);
  }

  @Patch(':alias')
  @RequierePermiso('contactos:escribir')
  @ApiOperation({ summary: 'Editar nombre o email (el alias no cambia)' })
  @ApiOkResponse({ type: ContactoDto })
  @NO_EXISTE
  @DATOS_MALOS
  editar(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('alias') alias: string,
    @Body({ schema: esquemaEditarContacto }) datos: EditarContacto,
  ): Promise<ContactoDto> {
    return this.contactos.editar(cliente.proyecto.id, alias, datos);
  }

  @Delete(':alias')
  @HttpCode(204)
  @RequierePermiso('contactos:escribir')
  @ApiOperation({
    summary:
      'Borrar contacto: deja de existir para la API, se borran su email y su Telegram, y su historial de avisos se conserva',
  })
  @ApiNoContentResponse({ description: 'Borrado' })
  @NO_EXISTE
  async borrar(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('alias') alias: string,
  ): Promise<void> {
    await this.contactos.borrar(cliente.proyecto.id, alias);
  }

  @Post(':alias/vincular-telegram')
  @RequierePermiso('contactos:escribir')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Código y enlace para que la persona vincule su Telegram (15 minutos, un solo uso)',
  })
  @ApiCreatedResponse({ type: VinculacionDto })
  @NO_EXISTE
  @ApiUnprocessableEntityResponse({
    description: 'El proyecto todavía no tiene bot (PROYECTO_SIN_BOT)',
    type: RespuestaErrorDto,
  })
  vincular(
    @CurrentUser() cliente: ClienteProyecto,
    @Param('alias') alias: string,
  ): Promise<VinculacionDto> {
    return this.contactos.vincularTelegram(cliente.proyecto.id, alias);
  }
}
