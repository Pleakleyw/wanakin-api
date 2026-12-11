import { Authenticate, CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorApi } from '../comun/error-api.js';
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
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Entrar al panel: devuelve un token JWT que vence en 8 horas' })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: RespuestaLoginDto })
  @ApiBadRequestResponse({ description: 'Cuerpo inválido (DATOS_INVALIDOS)', type: RespuestaErrorDto })
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos', type: RespuestaErrorDto })
  async login(@Body({ schema: esquemaLogin }) datos: DatosLogin): Promise<RespuestaLoginDto> {
    const usuario = await this.credenciales.verificar(datos.email, datos.password);
    // Correo inexistente, contraseña mala o usuario inactivo: misma respuesta, para no dar pistas.
    if (!usuario) throw new ErrorApi(401, 'NO_AUTENTICADO', 'Correo o contraseña incorrectos');

    const { accessToken, expiresIn } = await this.tokens.issue(usuario.id, { method: 'password' });
    return { accessToken, tipo: 'Bearer', expiraEn: expiresIn };
  }

  @Get('yo')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mis datos (prueba que el token sirve)' })
  @ApiOkResponse({ type: UsuarioPanelDto })
  @ApiUnauthorizedResponse({ description: 'Sin token, token vencido o usuario desactivado', type: RespuestaErrorDto })
  yo(@CurrentUser() usuario: UsuarioPanel): UsuarioPanel {
    return usuario;
  }
}
