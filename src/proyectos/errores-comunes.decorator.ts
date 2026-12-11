import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';

/** Respuestas de error que comparten todas las rutas de proyectos, para Swagger. */
export const ErroresComunes = () =>
  applyDecorators(
    ApiBadRequestResponse({
      description: 'Datos inválidos (DATOS_INVALIDOS)',
      type: RespuestaErrorDto,
    }),
    ApiUnauthorizedResponse({
      description: 'Sin token o token vencido (NO_AUTENTICADO)',
      type: RespuestaErrorDto,
    }),
    ApiNotFoundResponse({
      description: 'No existe (NO_ENCONTRADO)',
      type: RespuestaErrorDto,
    }),
  );
