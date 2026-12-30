import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development Vite serves the React app and forwards /api requests to Express.
// In production Express serves the built client/dist folder directly.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // listens on 0.0.0.0 so you can test from your phone on the same Wi-Fi
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
