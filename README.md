# Wanakin API

API de notificaciones para varios proyectos: cada proyecto se conecta con su **API key** y le pide a Wanakin "avisa de esto a estas personas". Wanakin arma el mensaje desde una plantilla, lo envía por **Telegram** y **correo**, lo reintenta si falla, evita duplicados y guarda el historial.

Su primer cliente es **WanaStreet**, una tienda de reventa de streetwear.

**En línea:** https://wanakin-api.vercel.app (documentación Swagger) · [estado de la API](https://wanakin-api.vercel.app/salud)

> **Estado:** en construcción. Paso 1 de 11 terminado: base del proyecto, conexión a la base de datos, `GET /salud` y documentación Swagger.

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
npm run start:dev
```

- Documentación interactiva: http://localhost:3000/docs
- Estado de la API y la base de datos: http://localhost:3000/salud

## Pruebas

```bash
npm test            # pruebas unitarias
npm run test:e2e    # pruebas de punta a punta (la base de datos se simula)
npm run lint
```

## Diseño

Todo el diseño (modelo de datos, rutas, reglas, formato de errores y orden de construcción) está en [docs/DISENO.md](docs/DISENO.md).

## Licencia

MIT
