import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { waitUntil } from '@vercel/functions';
import type { Response } from 'express';
import { ClavesRepositorio } from '../auth/claves.repositorio.js';
import { esClienteProyecto } from '../auth/usuario.js';
import { ErrorApi } from '../comun/error-api.js';
import { exigirLimite } from '../comun/limites/exigir-limite.js';
import { Limitador } from '../comun/limites/limitador.js';
import { limpiarTexto } from '../comun/logger.js';
import { PERMISO_REQUERIDO } from './permiso-requerido.js';

/** Peticiones por minuto que acepta cada API key en toda la zona /v1. */
export const LIMITE_POR_CLAVE = 120;

/** Corre después del guard de autenticación: la API key ya es válida y no está revocada. */
@Injectable()
export class PermisosGuard implements CanActivate {
  private readonly logger = new Logger('PermisosGuard');

  constructor(
    private readonly reflector: Reflector,
    private readonly limitador: Limitador,
    private readonly claves: ClavesRepositorio,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    // En un guard, AuthenticationContext todavía está vacío: el usuario está en request.user.
    const cliente = contexto
      .switchToHttp()
      .getRequest<{ user?: unknown }>().user;
    if (!esClienteProyecto(cliente))
      throw new ErrorApi(
        401,
        'NO_AUTENTICADO',
        'Esta ruta necesita la API key de un proyecto',
      );

    if (!cliente.proyecto.activo)
      throw new ErrorApi(403, 'SIN_PERMISO', 'El proyecto está desactivado');

    const permiso = this.reflector.getAllAndOverride<string | undefined>(
      PERMISO_REQUERIDO,
      [contexto.getHandler(), contexto.getClass()],
    );
    if (permiso && !cliente.clave.permisos.includes(permiso)) {
      throw new ErrorApi(
        403,
        'SIN_PERMISO',
        `Esta API key no tiene el permiso ${permiso}`,
        { permisoFaltante: permiso },
      );
    }

    await exigirLimite(
      this.limitador,
      contexto.switchToHttp().getResponse<Response>(),
      {
        clave: `v1:clave:${cliente.clave.id}`,
        limite: LIMITE_POR_CLAVE,
        ventanaSeg: 60,
      },
    );

    // Sin frenar la respuesta; waitUntil hace que Vercel no congele la función antes de terminar.
    waitUntil(
      this.claves.marcarUso(cliente.clave.id).catch((error: unknown) =>
        this.logger.error('No se pudo marcar el uso de la API key', {
          motivo: limpiarTexto(
            error instanceof Error ? error.message : String(error),
          ),
        }),
      ),
    );
    return true;
  }
}
