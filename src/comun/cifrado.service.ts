import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cifrar, descifrar, leerClaveCifrado } from './cifrado.js';

/** Cifra y descifra secretos guardados en la base con la clave CIFRADO_CLAVE. */
@Injectable()
export class CifradoService {
  private readonly clave: Buffer;

  constructor(config: ConfigService) {
    this.clave = leerClaveCifrado(config.getOrThrow<string>('CIFRADO_CLAVE'));
  }

  cifrar(texto: string, contexto: string): string {
    return cifrar(texto, this.clave, contexto);
  }

  descifrar(guardado: string, contexto: string): string {
    return descifrar(guardado, this.clave, contexto);
  }
}

/** Contexto del token del bot de un proyecto (va como dato autenticado del cifrado). */
export const contextoTokenBot = (proyectoId: string) =>
  `proyecto:${proyectoId}:telegramBotToken`;
