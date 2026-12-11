import { Authenticate } from '@nestjs/authentication';
import { applyDecorators, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeyProyecto } from '../auth/api-key-proyecto.provider.js';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';
import { PermisosGuard } from './permisos.guard.js';

/**
 * Zona /v1: solo API keys de proyectos (un JWT del panel no sirve aquí), proyecto activo,
 * permisos por clave y 120 peticiones por minuto por clave.
 */
export const ZonaV1 = () =>
  applyDecorators(
    Authenticate({ providers: [ApiKeyProyecto] }),
    UseGuards(PermisosGuard),
    ApiBearerAuth('api-key'),
    ApiUnauthorizedResponse({
      description:
        'Falta la API key, no es válida o fue revocada (NO_AUTENTICADO)',
      type: RespuestaErrorDto,
    }),
    ApiForbiddenResponse({
      description:
        'La clave no tiene el permiso o el proyecto está desactivado (SIN_PERMISO)',
      type: RespuestaErrorDto,
    }),
    ApiTooManyRequestsResponse({
      description:
        'Más de 120 peticiones por minuto con esta clave (DEMASIADAS_PETICIONES)',
      type: RespuestaErrorDto,
    }),
  );
