import { ApiProperty } from '@nestjs/swagger';

// Respuestas para Swagger. Los cuerpos de las peticiones salen de los esquemas Zod.

export class TelegramContactoDto {
  @ApiProperty({
    description: 'true si la persona ya abrió su enlace en Telegram',
  })
  vinculado!: boolean;
  @ApiProperty({ nullable: true, type: Date }) vinculadoEn!: Date | null;
}

export class ContactoDto {
  @ApiProperty({ example: 'admin' }) alias!: string;
  @ApiProperty({ example: 'Administrador' }) nombre!: string;
  @ApiProperty({ example: 'admin@wanastreet.pe', nullable: true, type: String })
  email!: string | null;
  @ApiProperty({ type: TelegramContactoDto }) telegram!: TelegramContactoDto;
  @ApiProperty() creadoEn!: Date;
}

export class PaginaContactosDto {
  @ApiProperty({ type: [ContactoDto] }) datos!: ContactoDto[];
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Pásalo como ?cursor= para la página siguiente',
  })
  siguienteCursor!: string | null;
}

export class VinculacionDto {
  @ApiProperty({
    example: 'K7M2Q9XA',
    description: 'Un solo uso, vence en 15 minutos',
  })
  codigo!: string;
  @ApiProperty({
    example: 'https://t.me/WanaStreetAvisosBot?start=K7M2Q9XA',
    description:
      'Mándale este enlace a la persona: al abrirlo y pulsar Iniciar, queda vinculada',
  })
  enlace!: string;
  @ApiProperty() expiraEn!: Date;
}
