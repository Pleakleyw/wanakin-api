import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // La base en memoria (PGlite) tarda unos segundos en arrancar.
    hookTimeout: 60_000,
    testTimeout: 30_000,
    // Valor de relleno: en las pruebas la base de datos se simula.
    env: {
      DATABASE_URL: 'postgresql://prueba:prueba@localhost:5432/prueba',
      JWT_SECRET: 'clave-de-prueba-solo-para-tests-e2e-0123456789',
      CIFRADO_CLAVE: 'Y2xhdmUtZGUtcHJ1ZWJhLXNvbG8tcGFyYS10ZXN0cyE',
      // Para que se registre el webhook (en el Telegram simulado).
      URL_PUBLICA: 'https://wanakin.test',
    },
  },
});
