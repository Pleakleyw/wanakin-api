import { ApiProperty } from '@nestjs/swagger';
import { PERMISOS } from './proyectos.schemas.js';

// Respuestas para Swagger. Los cuerpos de las peticiones (y sus ejemplos) salen de los esquemas Zod.

export class TelegramEstadoDto {
  @ApiProperty({
    description: 'Si el proyecto ya tiene guardado el token de su bot',
  })
  configurado!: boolean;
  @ApiProperty({ example: 'WanaStreetAvisosBot', nullable: true, type: String })
  botUsuario!: string | null;
  @ApiProperty({
    description:
      'Si Telegram ya sabe a qué URL mandar los mensajes del bot (en local es false: se usa el polling)',
  })
  webhook!: boolean;
}

export class ProyectoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'WanaStreet' }) nombre!: string;
  @ApiProperty({ example: 'wanastreet' }) slug!: string;
  @ApiProperty({ nullable: true, type: String }) correoRemitente!:
    string | null;
  @ApiProperty({ nullable: true, type: String }) correoNombreRemitente!:
    string | null;
  @ApiProperty({ nullable: true, type: String }) correoResponderA!:
    string | null;
  @ApiProperty({ example: 30 }) limitePorMinuto!: number;
  @ApiProperty() activo!: boolean;
  @ApiProperty({ type: TelegramEstadoDto }) telegram!: TelegramEstadoDto;
  @ApiProperty() creadoEn!: Date;
}

export class PaginaProyectosDto {
  @ApiProperty({ type: [ProyectoDto] }) datos!: ProyectoDto[];
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Pásalo como ?cursor= para la página siguiente',
  })
  siguienteCursor!: string | null;
}

export class ClaveDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Servidor de producción' }) nombre!: string;
  @ApiProperty({
    example: 'wk_3f9a1c0b7d2e4a65',
    description: 'Parte visible, para reconocer la clave',
  })
  prefijo!: string;
  @ApiProperty({ enum: PERMISOS, isArray: true }) permisos!: string[];
  @ApiProperty({ description: 'false si ya fue revocada' }) activa!: boolean;
  @ApiProperty({ nullable: true, type: Date }) ultimoUso!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) revocadaEn!: Date | null;
  @ApiProperty() creadoEn!: Date;
}

export class ClaveCreadaDto extends ClaveDto {
  @ApiProperty({
    example: 'wk_<prefijo>_<secreto>',
    description:
      'La clave completa (unos 80 caracteres). Cópiala de "Server response", no de este ejemplo. Se muestra UNA sola vez: guárdala ahora, Wanakin solo guarda su hash.',
  })
  apiKey!: string;
}

export class PaginaClavesDto {
  @ApiProperty({ type: [ClaveDto] }) datos!: ClaveDto[];
  @ApiProperty({ nullable: true, type: String }) siguienteCursor!:
    string | null;
}
