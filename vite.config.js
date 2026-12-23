import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

// `backend-elegido` se resuelve al construir: así el backend de prueba nunca entra en producción.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const backend = env.VITE_BACKEND === 'memoria' ? 'memoria' : 'supabase';
  return {
    base: './',
    resolve: {
      alias: {
        'backend-elegido': fileURLToPath(new URL(`./src/datos/${backend}.js`, import.meta.url)),
      },
    },
    optimizeDeps: { entries: ['index.html'] },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      watch: { ignored: ['**/blueprints/**', '**/referencia/**'] },
    },
    build: { target: 'es2022', manifest: 'manifiesto-archivos.json' },
  };
});
