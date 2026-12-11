import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { SaludController } from './salud.controller.js';

describe('SaludController', () => {
  const prisma = { $queryRaw: vi.fn() };
  let controller: SaludController;

  beforeEach(async () => {
    prisma.$queryRaw.mockReset();
    const modulo = await Test.createTestingModule({
      controllers: [SaludController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    controller = modulo.get(SaludController);
  });

  it('responde ok cuando la base de datos contesta', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const respuesta = await controller.revisar();

    expect(respuesta.estado).toBe('ok');
    expect(respuesta.baseDeDatos).toBe('ok');
    expect(respuesta.latenciaMs).toBeGreaterThanOrEqual(0);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('responde 503 cuando la base de datos no contesta', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(controller.revisar()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
