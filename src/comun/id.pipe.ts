import { Injectable, type PipeTransform } from '@nestjs/common';
import { ErrorApi } from './error-api.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un id de la ruta que no es un uuid no puede existir: 404, sin preguntar a la base. */
@Injectable()
export class IdPipe implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor))
      throw new ErrorApi(404, 'NO_ENCONTRADO', 'No existe');
    return valor.toLowerCase();
  }
}
