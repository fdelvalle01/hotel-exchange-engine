import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    extensions: ['.ts', '.tsx', '.mjs', '.js', '.mts', '.jsx', '.json'],
    alias: {
      '@hotel-exchange/assets-metadata': resolve(__dirname, '../../packages/assets-metadata/src/catalog.ts'),
      '@hotel-exchange/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@hotel-exchange/room-engine': resolve(__dirname, '../../packages/room-engine/src/index.ts'),
    },
  },
  server: {
    port: 5173,
  },
});
