import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PERMISOS } from './proyectos.schemas.js';

// Clases solo para la documentación de Swagger; la validación la hacen los esquemas Zod.

export class CrearProyectoDto {
  @ApiProperty({ example: 'WanaStreet' }) nombre!: string;
  @ApiProperty({
    example: 'wanastreet',
    description: 'Único; minúsculas, números y guiones. No se puede cambiar.',
  })
  slug!: string;
  @ApiPropertyOptional({ example: 'avisos@wanastreet.pe', nullable: true })
  correoRemitente?: string | null;
  @ApiPropertyOptional({ example: 'WanaStreet', nullable: true })
  correoNombreRemitente?: string | null;
  @ApiPropertyOptional({ example: 'hola@wanastreet.pe', nullable: true })
  correoResponderA?: string | null;
  @ApiPropertyOptional({ example: 30, minimum: 1, maximum: 600 })
  limitePorMinuto?: number;
}

export class EditarProyectoDto {
  @ApiPropertyOptional({ example: 'WanaStreet' }) nombre?: string;
  @ApiPropertyOptional({ nullable: true }) correoRemitente?: string | null;
  @ApiPropertyOptional({ nullable: true }) correoNombreRemitente?:
    string | null;
  @ApiPropertyOptional({ nullable: true }) correoResponderA?: string | null;
  @ApiPropertyOptional({ minimum: 1, maximum: 600 }) limitePorMinuto?: number;
  @ApiPropertyOptional({
    description: 'true para reactivar un proyecto desactivado',
  })
  activo?: boolean;
}

export class TelegramDto {
  @ApiProperty({
    description:
      'Token que da BotFather. Se guarda cifrado y nunca se devuelve.',
    format: 'password',
  })
  token!: string;
  @ApiProperty({ example: 'WanaStreetAvisosBot' }) botUsuario!: string;
}

export class TelegramEstadoDto {
  @ApiProperty({
    description: 'Si el proyecto ya tiene guardado el token de su bot',
  })
  configurado!: boolean;
  @ApiProperty({ example: 'WanaStreetAvisosBot', nullable: true, type: String })
  botUsuario!: string | null;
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

export class CrearClaveDto {
  @ApiProperty({ example: 'Servidor de producción' }) nombre!: string;
  @ApiProperty({
    enum: PERMISOS,
    isArray: true,
    example: ['notificaciones:enviar', 'contactos:escribir'],
  })
  permisos!: string[];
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
    example: 'wk_3f9a1c0b7d2e4a65_…',
    description:
      'La clave completa. Se muestra UNA sola vez: guárdala ahora, Wanakin solo guarda su hash.',
  })
  apiKey!: string;
}

export class PaginaClavesDto {
  @ApiProperty({ type: [ClaveDto] }) datos!: ClaveDto[];
  @ApiProperty({ nullable: true, type: String }) siguienteCursor!:
    string | null;
}
