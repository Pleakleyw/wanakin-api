import { Authenticate, CurrentUser } from '@nestjs/authentication';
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
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtPanel } from '../auth/jwt-panel.provider.js';
import type { UsuarioPanel } from '../auth/usuario.js';
import { IdPipe } from '../comun/id.pipe.js';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';
import {
  esquemaPaginacion,
  type Pagina,
  type Paginacion,
} from '../comun/paginacion.js';
import { ErroresComunes } from './errores-comunes.decorator.js';
import {
  ClaveCreadaDto,
  ClaveDto,
  PaginaClavesDto,
  PaginaProyectosDto,
  ProyectoDto,
} from './proyectos.dto.js';
import {
  type CrearClave,
  type CrearProyecto,
  type DatosTelegram,
  type EditarProyecto,
  esquemaCrearClave,
  esquemaCrearProyecto,
  esquemaEditarProyecto,
  esquemaTelegram,
} from './proyectos.schemas.js';
import { ProyectosService } from './proyectos.service.js';

const PAGINACION = [
  ApiQuery({
    name: 'limite',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  }),
  ApiQuery({
    name: 'cursor',
    required: false,
    description: 'El siguienteCursor de la página anterior',
  }),
];

@ApiTags('Panel: proyectos')
@ApiBearerAuth()
@Authenticate({ providers: [JwtPanel] })
@ErroresComunes()
@Controller('panel/proyectos')
export class ProyectosController {
  constructor(private readonly proyectos: ProyectosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar proyectos (más nuevos primero)' })
  @(PAGINACION[0])
  @(PAGINACION[1])
  @ApiOkResponse({ type: PaginaProyectosDto })
  listar(
    @Query({ schema: esquemaPaginacion }) pagina: Paginacion,
  ): Promise<Pagina<ProyectoDto>> {
    return this.proyectos.listar(pagina);
  }

  @Post()
  @ApiOperation({ summary: 'Crear proyecto' })
  @ApiCreatedResponse({ type: ProyectoDto })
  @ApiConflictResponse({
    description: 'El slug ya existe (YA_EXISTE)',
    type: RespuestaErrorDto,
  })
  crear(
    @Body({ schema: esquemaCrearProyecto }) datos: CrearProyecto,
    @CurrentUser() usuario: UsuarioPanel,
  ): Promise<ProyectoDto> {
    return this.proyectos.crear(datos, usuario.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ver proyecto' })
  @ApiOkResponse({ type: ProyectoDto })
  ver(@Param('id', IdPipe) id: string): Promise<ProyectoDto> {
    return this.proyectos.ver(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar nombre, remitente, límite, o reactivar' })
  @ApiOkResponse({ type: ProyectoDto })
  editar(
    @Param('id', IdPipe) id: string,
    @Body({ schema: esquemaEditarProyecto }) datos: EditarProyecto,
    @CurrentUser() usuario: UsuarioPanel,
  ): Promise<ProyectoDto> {
    return this.proyectos.editar(id, datos, usuario.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Desactivar (no borra: conserva su historial y se puede reactivar)',
  })
  @ApiNoContentResponse({ description: 'Desactivado' })
  desactivar(
    @Param('id', IdPipe) id: string,
    @CurrentUser() usuario: UsuarioPanel,
  ): Promise<void> {
    return this.proyectos.desactivar(id, usuario.id);
  }

  @Put(':id/telegram')
  @ApiOperation({
    summary: 'Conectar el bot de Telegram del proyecto',
    description:
      'Pega el token que te dio BotFather. Wanakin lo confirma con Telegram, lee el usuario del bot, registra el webhook y guarda el token cifrado (nunca se devuelve).',
  })
  @ApiOkResponse({ type: ProyectoDto })
  @ApiServiceUnavailableResponse({
    description: 'Telegram no responde (SERVICIO_NO_DISPONIBLE)',
    type: RespuestaErrorDto,
  })
  guardarTelegram(
    @Param('id', IdPipe) id: string,
    @Body({ schema: esquemaTelegram }) datos: DatosTelegram,
    @CurrentUser() usuario: UsuarioPanel,
    @Req() peticion: Request,
  ): Promise<ProyectoDto> {
    return this.proyectos.guardarTelegram(
      id,
      datos,
      usuario.id,
      `${peticion.protocol}://${peticion.get('host') ?? ''}`,
    );
  }

  @Get(':id/claves')
  @ApiOperation({
    summary: 'Listar API keys (solo el prefijo, nunca la clave)',
  })
  @(PAGINACION[0])
  @(PAGINACION[1])
  @ApiOkResponse({ type: PaginaClavesDto })
  listarClaves(
    @Param('id', IdPipe) id: string,
    @Query({ schema: esquemaPaginacion }) pagina: Paginacion,
  ): Promise<Pagina<ClaveDto>> {
    return this.proyectos.listarClaves(id, pagina);
  }

  @Post(':id/claves')
  // La respuesta trae la clave completa: que ningún navegador ni proxy la guarde.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Crear API key (la clave completa se muestra una sola vez)',
  })
  @ApiCreatedResponse({ type: ClaveCreadaDto })
  @ApiUnprocessableEntityResponse({
    description: 'El proyecto ya tiene 20 API keys activas (LIMITE_CLAVES)',
    type: RespuestaErrorDto,
  })
  crearClave(
    @Param('id', IdPipe) id: string,
    @Body({ schema: esquemaCrearClave }) datos: CrearClave,
    @CurrentUser() usuario: UsuarioPanel,
  ): Promise<ClaveCreadaDto> {
    return this.proyectos.crearClave(id, datos, usuario.id);
  }

  @Delete(':id/claves/:claveId')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Revocar API key (deja de servir al instante; no se puede deshacer)',
  })
  @ApiNoContentResponse({ description: 'Revocada (o ya lo estaba)' })
  revocarClave(
    @Param('id', IdPipe) id: string,
    @Param('claveId', IdPipe) claveId: string,
    @CurrentUser() usuario: UsuarioPanel,
  ): Promise<void> {
    return this.proyectos.revocarClave(id, claveId, usuario.id);
  }
}
