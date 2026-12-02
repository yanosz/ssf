/*
 * Writes the request bodies of the draft and the picture set exactly as the app builds them
 * (prompt, schema, pictures), without model and effort, for ai-latency.sh (docs/reqs.txt Id 37).
 * Not part of `pnpm test`; run it with its own config:
 *   SPIKE_DIR=<dir> SPIKE_OFFERS=<id8>,<id8> pnpm exec vitest run \
 *     --config docs/spikes/ai-latency.vitest.config.mts
 * Input per offer: <dir>/offer-<id8>.json (a copy of the offer file from the app's offers
 * folder) and <dir>/img-<id8>/*.jpg (its pictures as the app sends them, in order).
 * Output: <dir>/req/draft-<id8>.json and <dir>/req/pictures-<id8>.json.
 */
import { test } from 'vitest'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { z } from 'zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { DRAFT_SYSTEM_PROMPT, ItemDraftSchema, draftUserPrompt } from '@shared/ai/draft'
import { PICTURES_SYSTEM_PROMPT, PictureSetSchema, picturesUserPrompt } from '@shared/ai/pictures'

const dir = process.env.SPIKE_DIR ?? ''
const format = (schema: z.ZodType): unknown => JSON.parse(JSON.stringify(zodOutputFormat(schema)))
const out = (name: string, body: unknown): void =>
  writeFileSync(join(dir, 'req', `${name}.json`), JSON.stringify(body))

test('dump request bodies', () => {
  mkdirSync(join(dir, 'req'), { recursive: true })
  for (const id of (process.env.SPIKE_OFFERS ?? '').split(',').filter(Boolean)) {
    const imgDir = join(dir, `img-${id}`)
    const images = readdirSync(imgDir)
      .sort()
      .map((f) => readFileSync(join(imgDir, f)).toString('base64'))
    const blocks = images.map((data) => ({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data }
    }))
    const offer = JSON.parse(readFileSync(join(dir, `offer-${id}.json`), 'utf8'))
    out(`draft-${id}`, {
      max_tokens: 8000,
      system: DRAFT_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            ...blocks,
            { type: 'text', text: draftUserPrompt(images.length, offer.barcodeCheck ?? null) }
          ]
        }
      ],
      output_config: { format: format(ItemDraftSchema) }
    })
    out(`pictures-${id}`, {
      max_tokens: 8000,
      system: PICTURES_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            ...blocks,
            { type: 'text', text: picturesUserPrompt(images.length, offer.title) }
          ]
        }
      ],
      output_config: { format: format(PictureSetSchema) }
    })
  }
})
