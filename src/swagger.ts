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
        'con una API key, y Wanakin se encarga de enviarlos, reintentarlos y guardar el historial.\n\n' +
        'Para probar el panel: haz login en `POST /panel/auth/login` y el token queda puesto solo en Authorize.',
    )
    .setVersion('0.1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'wk_...',
        description:
          'API key de un proyecto (rutas /v1): pega la apiKey completa que devolvió POST /panel/proyectos/{id}/claves en "Server response", sin comillas.',
      },
      'api-key',
    )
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
    swaggerOptions: {
      // El token sigue puesto al recargar /docs (se guarda en el navegador de quien prueba).
      persistAuthorization: true,
      responseInterceptor: ponerTokenTrasLogin,
    },
  });
}

/**
 * Corre en el navegador, dentro de Swagger UI: cuando el login responde bien, pone el token
 * en "Authorize" (esquema bearer), así se puede probar /panel/auth/yo sin copiar y pegar.
 * Swagger la copia como texto: no puede usar nada de fuera de la función.
 */
function ponerTokenTrasLogin(respuesta: {
  ok: boolean;
  url: string;
  body?: { accessToken?: unknown };
}) {
  const token = respuesta.body?.accessToken;
  if (
    respuesta.ok &&
    respuesta.url.endsWith('/panel/auth/login') &&
    typeof token === 'string'
  ) {
    // Lo mismo que hace el botón Authorize (y así también se guarda al recargar).
    const ui = (globalThis as unknown as { ui: SwaggerUiNavegador }).ui;
    const esquema = ui.specSelectors.securityDefinitions().get('bearer').toJS();
    ui.authActions.authorizeWithPersistOption({
      bearer: { name: 'bearer', schema: esquema, value: token },
    });
  }
  return respuesta;
}

/** Lo poco de Swagger UI (en el navegador) que usa ponerTokenTrasLogin. */
interface SwaggerUiNavegador {
  specSelectors: {
    securityDefinitions(): { get(nombre: string): { toJS(): object } };
  };
  authActions: { authorizeWithPersistOption(datos: object): void };
}
