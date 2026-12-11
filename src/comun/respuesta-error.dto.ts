import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Solo para la documentación: el formato de todas las respuestas de error (DISENO.md §8). */
class DetalleErrorDto {
  @ApiProperty({
    example: 'VARIABLE_FALTANTE',
    description: 'Código estable para que el programa decida qué hacer',
  })
  codigo!: string;

  @ApiProperty({
    example: "Falta la variable 'talla' de la plantilla 'orden_por_revisar'",
  })
  mensaje!: string;

  @ApiPropertyOptional({
    example: { faltantes: ['talla'] },
    description: 'Datos extra según el código',
  })
  detalles?: Record<string, unknown>;

  @ApiProperty({
    example: '7d2e4c1a-0b9f-4f3e-9a51-2c8d6e0f1b23',
    description:
      'El mismo valor de la cabecera x-correlation-id: sirve para buscar la petición en los logs',
  })
  correlationId!: string;
}

export class RespuestaErrorDto {
  @ApiProperty({ type: DetalleErrorDto })
  error!: DetalleErrorDto;
}
