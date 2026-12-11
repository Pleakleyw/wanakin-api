import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import type { ClienteProyecto } from '../auth/usuario.js';
import { PERMISOS } from '../proyectos/proyectos.schemas.js';
import { ZonaV1 } from './zona-v1.js';

class ProyectoV1Dto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'wanastreet' }) slug!: string;
  @ApiProperty({ example: 'WanaStreet' }) nombre!: string;
}

class YoV1Dto {
  @ApiProperty({ type: ProyectoV1Dto }) proyecto!: ProyectoV1Dto;
  @ApiProperty({ example: 'wk_3f9a1c0b7d2e4a65' }) prefijo!: string;
  @ApiProperty({ enum: PERMISOS, isArray: true }) permisos!: string[];
}

@ApiTags('v1: proyectos')
@ZonaV1()
@Controller('v1')
export class V1Controller {
  @Get('yo')
  @ApiOperation({
    summary:
      'Prueba tu API key: devuelve tu proyecto y los permisos de la clave',
  })
  @ApiOkResponse({ type: YoV1Dto })
  yo(@CurrentUser() cliente: ClienteProyecto): YoV1Dto {
    const { id, slug, nombre } = cliente.proyecto;
    return {
      proyecto: { id, slug, nombre },
      prefijo: cliente.clave.prefijo,
      permisos: cliente.clave.permisos,
    };
  }
}
