import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// All dependencies are bundled locally. The optional /api/tts route is proxied to the
// local TTS adapter (server/tts-proxy.mjs) and is only used for synthetic demo data.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5317,
    proxy: { '/api/tts': 'http://localhost:8787' },
  },
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
