import { ApiProperty } from '@nestjs/swagger';

/** Solo para la documentación de Swagger. */
export class LoginDto {
  @ApiProperty({ example: 'admin@wanastreet.pe' })
  email!: string;

  @ApiProperty({ example: 'tu-contraseña', format: 'password' })
  password!: string;
}

export class RespuestaLoginDto {
  @ApiProperty({
    description: 'JWT para la cabecera Authorization: Bearer <token>',
  })
  accessToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tipo!: 'Bearer';

  @ApiProperty({
    example: 28800,
    description: 'Segundos hasta que vence (8 horas)',
  })
  expiraEn!: number;
}

export class UsuarioPanelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'admin@wanastreet.pe' })
  email!: string;

  @ApiProperty({ example: 'Administrador' })
  nombre!: string;

  @ApiProperty({ enum: ['ADMIN'] })
  rol!: string;
}
