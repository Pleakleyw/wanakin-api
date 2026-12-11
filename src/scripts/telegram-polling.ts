/**
 * Bot de Telegram en local, sin webhook (en tu PC no hay URL pública a la que Telegram llame).
 *
 *   npm run build && npm run telegram:polling -- <id del proyecto>
 *
 * Pregunta a Telegram por mensajes nuevos (long polling) y los pasa por el MISMO código que el
 * webhook. Usa un bot de pruebas: si el bot ya tiene webhook (producción), Telegram no deja
 * usar el polling. Ctrl+C para salir.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { CifradoService, contextoTokenBot } from '../comun/cifrado.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ErrorTelegram, TelegramApi } from '../telegram/telegram-api.js';
import { VinculacionService } from '../telegram/vinculacion.service.js';

async function main(): Promise<void> {
  const proyectoId = process.argv[2];
  if (!proyectoId) {
    console.error('Uso: npm run telegram:polling -- <id del proyecto>');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const prisma = app.get(PrismaService);
    const proyecto = await prisma.proyecto.findUnique({
      where: { id: proyectoId },
      select: { id: true, nombre: true, activo: true, telegramBotToken: true },
    });
    if (!proyecto?.telegramBotToken) {
      console.error(
        'Ese proyecto no existe o todavía no tiene bot de Telegram.',
      );
      process.exitCode = 1;
      return;
    }
    const token = app
      .get(CifradoService)
      .descifrar(proyecto.telegramBotToken, contextoTokenBot(proyecto.id));
    const telegram = app.get(TelegramApi);
    const vinculacion = app.get(VinculacionService);

    console.log(
      `Escuchando el bot de "${proyecto.nombre}". Ctrl+C para salir.`,
    );
    let offset: number | undefined;
    for (;;) {
      let actualizaciones;
      try {
        actualizaciones = await telegram.getUpdates(token, {
          offset,
          esperaSeg: 25,
        });
      } catch (error) {
        if (error instanceof ErrorTelegram && /webhook/i.test(error.message)) {
          console.error(
            'Este bot tiene webhook registrado: usa otro bot para pruebas locales.',
          );
          process.exitCode = 1;
          return;
        }
        console.error((error as Error).message);
        await new Promise((listo) => setTimeout(listo, 3_000));
        continue;
      }
      // Nombre y estado al día, por si se cambian mientras corre el script.
      const actual = await prisma.proyecto.findUnique({
        where: { id: proyecto.id },
        select: { id: true, nombre: true, activo: true },
      });
      for (const actualizacion of actualizaciones) {
        offset = actualizacion.update_id + 1;
        try {
          const respuesta = await vinculacion.procesar(
            actual ?? { ...proyecto, activo: false },
            actualizacion,
          );
          if (respuesta)
            await telegram.sendMessage(
              token,
              respuesta.chatId,
              respuesta.texto,
            );
        } catch (error) {
          // Un mensaje que falla no detiene el bot. Sin el texto: puede traer el código.
          console.error(
            'No se pudo procesar un mensaje:',
            (error as Error).message,
          );
        }
      }
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
