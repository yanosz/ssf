// Runs only the request dumps in docs/spikes (outside src/, so `pnpm test` never picks them up),
// with the app's `@shared` alias.
import { fileURLToPath } from 'url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../src/shared', import.meta.url)) } },
  test: { include: ['docs/spikes/*-dump.test.ts'], environment: 'node' }
})
