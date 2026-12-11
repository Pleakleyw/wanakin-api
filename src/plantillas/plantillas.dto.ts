import { ApiProperty } from '@nestjs/swagger';
import { CANALES } from './armado.js';

// Respuestas para Swagger. Los cuerpos de las peticiones salen de los esquemas Zod.

export class PlantillaDto {
  @ApiProperty({ example: 'orden_por_revisar' }) clave!: string;
  @ApiProperty({ nullable: true, type: String }) telegramTexto!: string | null;
  @ApiProperty({ nullable: true, type: String }) correoAsunto!: string | null;
  @ApiProperty({ nullable: true, type: String }) correoHtml!: string | null;
  @ApiProperty({
    enum: CANALES,
    isArray: true,
    example: ['telegram', 'correo'],
  })
  canales!: string[];
  @ApiProperty({
    example: ['orden', 'producto', 'talla', 'monto', 'enlace'],
    description: 'Las variables que usa: hay que mandarlas todas al enviar',
  })
  variables!: string[];
  @ApiProperty() creadoEn!: Date;
  @ApiProperty() actualizadoEn!: Date;
}

export class PaginaPlantillasDto {
  @ApiProperty({ type: [PlantillaDto] }) datos!: PlantillaDto[];
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Pásalo como ?cursor= para la página siguiente',
  })
  siguienteCursor!: string | null;
}

class TelegramArmadoDto {
  @ApiProperty({
    example:
      '🛒 Orden #1042 pagada: Off-White Dunk Low talla 42, S/ 1250.00. Revísala: https://wanastreet.pe/admin/ordenes/1042',
  })
  texto!: string;
}

class CorreoArmadoDto {
  @ApiProperty({ example: 'Orden #1042 pendiente de aprobación' })
  asunto!: string;
  @ApiProperty() html!: string;
}

export class VistaPreviaDto {
  @ApiProperty({ type: TelegramArmadoDto, required: false })
  telegram?: TelegramArmadoDto;
  @ApiProperty({ type: CorreoArmadoDto, required: false })
  correo?: CorreoArmadoDto;
}
