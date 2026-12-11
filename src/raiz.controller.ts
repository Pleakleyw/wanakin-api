import { Public } from '@nestjs/authentication';
import { Controller, Get, Redirect } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

/** Quien abre la dirección principal de la API llega a la documentación. */
@Public()
@ApiExcludeController()
@Controller()
export class RaizController {
  @Get()
  @Redirect('/docs', 302)
  irADocumentacion(): void {}
}
