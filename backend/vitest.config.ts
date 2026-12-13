import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Force a hermetic, offline, in-memory run: no disk writes, no real API.
    env: {
      NODE_ENV: 'test',
      LOCALDB_PATH: ':memory:',
      OPENAI_API_KEY: '',
    },
  },
});
