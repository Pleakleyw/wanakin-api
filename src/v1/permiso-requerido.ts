import { SetMetadata } from '@nestjs/common';
import type { Permiso } from '../proyectos/proyectos.schemas.js';

export const PERMISO_REQUERIDO = 'wanakin:permiso';

/** El permiso de la API key que necesita esta ruta (DISENO §3). */
export const RequierePermiso = (permiso: Permiso) =>
  SetMetadata(PERMISO_REQUERIDO, permiso);
