import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

process.env.TZ = 'America/Santo_Domingo';

export default defineConfig({
  resolve: {
    alias: {
      'backend-elegido': fileURLToPath(new URL('./src/datos/memoria.js', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/{unit,bd,paridad}/**/*.test.js'],
    exclude: ['node_modules/**', 'blueprints/**', 'referencia/**'],
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
