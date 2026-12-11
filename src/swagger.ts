import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

// En Vercel los archivos estáticos de swagger-ui-dist no viajan con la función,
// así que la interfaz se carga desde un CDN (misma versión que trae @nestjs/swagger).
const SWAGGER_UI_CDN = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.35.0';

export function configurarSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Wanakin API')
    .setDescription(
      'API de notificaciones: cualquier proyecto envía avisos por Telegram y correo ' +
        'con una API key, y Wanakin se encarga de enviarlos, reintentarlos y guardar el historial.',
    )
    .setVersion('0.1.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-api-key' }, 'api-key')
    .addBearerAuth()
    .build();

  // Se arma recién cuando alguien abre /docs: no retrasa el arranque de la función.
  const crearDocumento = () => {
    const documento = SwaggerModule.createDocument(app, config);
    documento.paths['/docs-json'] = {
      get: {
        tags: ['Documentación'],
        summary: 'Este documento OpenAPI',
        responses: { '200': { description: 'El documento' } },
      },
    };
    return documento;
  };

  SwaggerModule.setup('docs', app, crearDocumento, {
    customSiteTitle: 'Wanakin API',
    customCssUrl: `${SWAGGER_UI_CDN}/swagger-ui.css`,
    customJs: [
      `${SWAGGER_UI_CDN}/swagger-ui-bundle.js`,
      `${SWAGGER_UI_CDN}/swagger-ui-standalone-preset.js`,
    ],
  });
}
