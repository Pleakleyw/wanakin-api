import {
  Authenticate,
  CurrentUser,
  Public,
  TokenService,
} from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorApi } from '../comun/error-api.js';
import { exigirLimite } from '../comun/limites/exigir-limite.js';
import { Limitador } from '../comun/limites/limitador.js';
import { RespuestaErrorDto } from '../comun/respuesta-error.dto.js';
import { LoginDto, RespuestaLoginDto, UsuarioPanelDto } from './auth.dto.js';
import { type DatosLogin, esquemaLogin } from './auth.schemas.js';
import { CredencialesService } from './credenciales.service.js';
import { JwtPanel } from './jwt-panel.provider.js';
import type { UsuarioPanel } from './usuario.js';

@ApiTags('Panel: autenticación')
// Solo el JWT del panel abre estas rutas (en el paso 5 llegan las API keys de los proyectos).
@Authenticate({ providers: [JwtPanel] })
@Controller('panel/auth')
export class AuthController {
  constructor(
    private readonly credenciales: CredencialesService,
    private readonly tokens: TokenService,
    private readonly limitador: Limitador,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Entrar al panel: devuelve un token JWT que vence en 8 horas',
  })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: RespuestaLoginDto })
  @ApiBadRequestResponse({
    description: 'Cuerpo inválido (DATOS_INVALIDOS)',
    type: RespuestaErrorDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Correo o contraseña incorrectos',
    type: RespuestaErrorDto,
  })
  @ApiTooManyRequestsResponse({
    description: 'Más de 5 intentos por minuto desde la misma IP',
    type: RespuestaErrorDto,
  })
  async login(
    @Body({ schema: esquemaLogin }) datos: DatosLogin,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaLoginDto> {
    // Antes de verificar la contraseña: un ataque de fuerza bruta no llega a gastar scrypt.
    // Si Redis no responde, 10 por minuto en la memoria de la instancia.
    await exigirLimite(this.limitador, respuesta, {
      clave: `login:ip:${peticion.ip ?? 'desconocida'}`,
      limite: 5,
      ventanaSeg: 60,
      respaldoEnMemoria: 10,
    });
    const usuario = await this.credenciales.verificar(
      datos.email,
      datos.password,
    );
    // Correo inexistente, contraseña mala o usuario inactivo: misma respuesta, para no dar pistas.
    if (!usuario)
      throw new ErrorApi(
        401,
        'NO_AUTENTICADO',
        'Correo o contraseña incorrectos',
      );

    const { accessToken, expiresIn } = await this.tokens.issue(usuario.id, {
      method: 'password',
    });
    return { accessToken, tipo: 'Bearer', expiraEn: expiresIn };
  }

  @Get('yo')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mis datos (prueba que el token sirve)' })
  @ApiOkResponse({ type: UsuarioPanelDto })
  @ApiUnauthorizedResponse({
    description: 'Sin token, token vencido o usuario desactivado',
    type: RespuestaErrorDto,
  })
  yo(@CurrentUser() usuario: UsuarioPanel): UsuarioPanel {
    // Esta ruta solo acepta JwtPanel, así que siempre es un UsuarioPanel.
    return usuario;
  }
}
