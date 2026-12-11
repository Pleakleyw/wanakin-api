import { Public } from '@nestjs/authentication';
import { Controller, Get, Logger } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorApi } from '../comun/error-api.js';
import { limpiarTexto } from '../comun/logger.js';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface RespuestaSalud {
  estado: 'ok';
  baseDeDatos: 'ok';
  latenciaMs: number;
}

@Public()
@ApiTags('Salud')
@Controller('salud')
export class SaludController {
  private readonly logger = new Logger(SaludController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: 'Revisa que la API esté viva y que la base de datos responda',
  })
  @ApiOkResponse({
    description: 'La API y la base de datos responden',
    schema: { example: { estado: 'ok', baseDeDatos: 'ok', latenciaMs: 12 } },
  })
  @ApiServiceUnavailableResponse({
    description: 'La base de datos no responde (código SERVICIO_NO_DISPONIBLE)',
    type: RespuestaErrorDto,
  })
  async revisar(): Promise<RespuestaSalud> {
    const inicio = Date.now();
    try {
      // Consulta mínima: prueba de verdad la conexión, no solo que el proceso esté vivo.
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      this.logger.error('La base de datos no responde', {
        motivo: limpiarTexto(
          error instanceof Error ? error.message : String(error),
        ),
      });
      throw new ErrorApi(
        503,
        'SERVICIO_NO_DISPONIBLE',
        'La base de datos no responde',
      );
    }
    return { estado: 'ok', baseDeDatos: 'ok', latenciaMs: Date.now() - inicio };
  }
}
