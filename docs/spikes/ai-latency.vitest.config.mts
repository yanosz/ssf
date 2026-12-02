// Runs only ai-latency-dump.test.ts (outside src/, so `pnpm test` never picks it up), with the
// app's `@shared` alias.
import { fileURLToPath } from 'url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../src/shared', import.meta.url)) } },
  test: { include: ['docs/spikes/ai-latency-dump.test.ts'], environment: 'node' }
})
