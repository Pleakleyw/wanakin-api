import {
  type ApiKeyRecord,
  ApiKeyProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { ClavesRepositorio } from './claves.repositorio.js';
import type { ClienteProyecto } from './usuario.js';

/**
 * `Authorization: Bearer wk_<id>_<secreto>` de los proyectos (zona /v1). El paquete oficial
 * revisa el formato, compara el SHA-256 en tiempo constante (con el mismo trabajo si el id no
 * existe) y responde 401. Una clave revocada no se encuentra: 401. El proyecto desactivado se
 * revisa después, en el guard de permisos (403), porque la clave en sí es válida.
 */
@Injectable()
export class ApiKeyProyecto extends ApiKeyProvider<ClienteProyecto> {
  constructor(
    private readonly claves: ClavesRepositorio,
    registro: AuthenticationRegistry,
  ) {
    super({ prefix: 'wk' });
    registro.registerProvider(this, { order: 2 });
  }

  protected async findKey(
    id: string,
  ): Promise<ApiKeyRecord<ClienteProyecto> | null> {
    const encontrada = await this.claves.buscarActiva(`wk_${id}`);
    return encontrada
      ? { hash: encontrada.hash, user: encontrada.cliente }
      : null;
  }
}
