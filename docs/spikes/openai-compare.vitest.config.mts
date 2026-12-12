// Runs only the model comparison in docs/spikes (outside src/, so `pnpm test` never picks it up;
// it makes real, paid API calls), with the app's `@shared` alias.
import { fileURLToPath } from 'url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../src/shared', import.meta.url)) } },
  test: { include: ['docs/spikes/openai-compare.test.ts'], environment: 'node' }
})
