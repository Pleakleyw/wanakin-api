import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ErrorApi } from './error-api.js';
import { traducir } from './filtro-errores.js';

const req = {
  method: 'GET',
  originalUrl: '/proyectos/7?email=ana@correo.com',
} as Request;

describe('traducir', () => {
  it('respeta un ErrorApi tal cual', () => {
    const t = traducir(
      new ErrorApi(422, 'VARIABLE_FALTANTE', "Falta 'talla'", {
        faltantes: ['talla'],
      }),
      req,
    );

    expect(t).toEqual({
      estado: 422,
      codigo: 'VARIABLE_FALTANTE',
      mensaje: "Falta 'talla'",
      detalles: { faltantes: ['talla'] },
    });
  });

  it('un error de un proveedor externo con .status es un 500, no copia el estado del proveedor', () => {
    // Así fallaría un cliente HTTP hacia Telegram o Resend con 401/404/429.
    const deProveedor = Object.assign(new Error('Unauthorized'), {
      status: 401,
    });

    expect(traducir(deProveedor, req)).toMatchObject({
      estado: 500,
      codigo: 'ERROR_INTERNO',
    });
  });

  it('un 400 propio cuya causa es un SyntaxError no se confunde con JSON roto', () => {
    const t = traducir(
      new BadRequestException('Fecha inválida', {
        cause: new SyntaxError('x'),
      }),
      req,
    );

    expect(t.mensaje).toBe('Los datos enviados no son válidos');
  });

  it('reconoce los errores del lector del cuerpo por su type', () => {
    const jsonRoto = Object.assign(new SyntaxError('Unexpected end'), {
      status: 400,
      type: 'entity.parse.failed',
    });
    const muyGrande = Object.assign(new Error('too large'), {
      status: 413,
      type: 'entity.too.large',
    });

    expect(traducir(jsonRoto, req)).toMatchObject({
      estado: 400,
      mensaje: 'El cuerpo no es un JSON válido',
    });
    expect(traducir(muyGrande, req)).toMatchObject({
      estado: 413,
      codigo: 'CUERPO_DEMASIADO_GRANDE',
    });
  });

  it('un 404 de Nest que no es de ruta usa el mensaje genérico', () => {
    expect(traducir(new NotFoundException(), req)).toMatchObject({
      estado: 404,
      mensaje: 'No existe lo que se pidió',
    });
  });

  it('una ruta inexistente se informa sin la query string', () => {
    const t = traducir(
      new NotFoundException('Cannot GET /proyectos/7?email=ana@correo.com'),
      req,
    );

    expect(t.mensaje).toBe('No existe la ruta GET /proyectos/7');
  });

  it('otros 4xx de Nest conservan su estado con un código genérico', () => {
    expect(traducir(new UnprocessableEntityException(), req)).toMatchObject({
      estado: 422,
      codigo: 'DATOS_INVALIDOS',
    });
  });
});
