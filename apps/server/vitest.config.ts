import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    environment: 'node',
  },
  resolve: {
    alias: {
      '@hotel-exchange/room-engine': resolve(__dirname, '../../packages/room-engine/src/index.ts'),
      '@hotel-exchange/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@hotel-exchange/assets-metadata': resolve(__dirname, '../../packages/assets-metadata/src/catalog.ts'),
    },
  },
});
