# Wanakin API

API de notificaciones para varios proyectos: cada proyecto se conecta con su **API key** y le pide a Wanakin "avisa de esto a estas personas". Wanakin arma el mensaje desde una plantilla, lo envía por **Telegram** y **correo**, lo reintenta si falla, evita duplicados y guarda el historial.

Su primer cliente es **WanaStreet**, una tienda de reventa de streetwear.

**En línea:** https://wanakin-api.vercel.app (documentación Swagger) · [estado de la API](https://wanakin-api.vercel.app/salud)

> **Estado:** en construcción. Pasos 1 a 7 de 11 terminados: base del proyecto, conexión a la base de datos, `GET /salud`, documentación Swagger, formato único de errores, `x-correlation-id` en respuestas y logs, login del panel con JWT, proyectos con API keys (guardadas como hash) y el token del bot cifrado, la zona `/v1` con API keys, permisos por clave y límites en Redis, contactos que vinculan su Telegram con un código de un solo uso (webhook del bot), y plantillas de Telegram y correo con variables escapadas, enlaces solo https y vista previa.

## Errores y seguimiento

Todas las respuestas de error tienen la misma forma:

```json
{ "error": {
    "codigo": "NO_ENCONTRADO",
    "mensaje": "No existe la ruta GET /x",
    "correlationId": "orden-1042" } }
```

Manda la cabecera `x-correlation-id` (o deja que la API genere una) y la recibirás de vuelta en la respuesta. Con ese mismo id se encuentra la petición en los logs. La lista de códigos está en [docs/DISENO.md](docs/DISENO.md#8-formato-de-errores).

## Tecnología

- **NestJS 12** (TypeScript, ESM) con Swagger (OpenAPI)
- **PostgreSQL** (Neon) con **Prisma 7**
- **Vercel** para el despliegue
- **Vitest** para las pruebas, **oxlint** para el estilo

## Correr en local

Necesitas Node.js 22.12 o superior y una base PostgreSQL (una rama de desarrollo en Neon, o `docker compose up -d`).

```bash
npm install
cp .env.example .env        # y completa DATABASE_URL y DIRECT_URL
npm run db:migrate          # crea las tablas
npm run build && npm run admin:crear   # crea el admin con ADMIN_EMAIL, ADMIN_NOMBRE y ADMIN_PASSWORD del .env
npm run start:dev
```

- Documentación interactiva: http://localhost:3000/docs
- Estado de la API y la base de datos: http://localhost:3000/salud

## Pruebas

```bash
npm test            # pruebas unitarias
npm run test:e2e    # pruebas de punta a punta (PostgreSQL real en memoria con PGlite: no hace falta Docker)
npm run lint
```

## Diseño

Todo el diseño (modelo de datos, rutas, reglas, formato de errores y orden de construcción) está en [docs/DISENO.md](docs/DISENO.md).

## Licencia

MIT
