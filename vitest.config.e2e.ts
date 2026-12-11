import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Valor de relleno: en las pruebas la base de datos se simula.
    env: { DATABASE_URL: 'postgresql://prueba:prueba@localhost:5432/prueba' },
  },
});
