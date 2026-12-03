/*
 * Writes the request body of the text review (docs/reqs.txt Id 36) exactly as the app builds it
 * (system prompt, user prompt, schema), without model and effort, for ai-latency.sh. Used to
 * compare review prompts on real offers: dump, change the prompt, dump under another tag, run
 * both. Not part of `pnpm test`; run it with its own config:
 *   SPIKE_DIR=<dir> SPIKE_OFFERS=<id8>,<id8> [SPIKE_TAG=new] pnpm exec vitest run \
 *     --config docs/spikes/ai-latency.vitest.config.mts text-review
 * Input per offer: <dir>/offer-<id8>.json (a copy of the offer file; the review gets its title,
 * description and bullets, so put a draft round's text there to review that).
 * Output: <dir>/req/review-<id8>[-<tag>].json.
 */
import { test } from 'vitest'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { REVIEW_SYSTEM_PROMPT, TextReviewSchema, reviewUserPrompt } from '@shared/ai/review'

const dir = process.env.SPIKE_DIR ?? ''
const tag = process.env.SPIKE_TAG ? `-${process.env.SPIKE_TAG}` : ''

/** eBay's usual condition names; the app reads them per category from eBay. */
const CONDITIONS: Record<number, string> = {
  1000: 'Neu',
  1500: 'Neu: Sonstige (siehe Artikelbeschreibung)',
  3000: 'Gebraucht',
  6000: 'Akzeptabel',
  7000: 'Als Ersatzteil / defekt'
}

test('dump review request bodies', () => {
  mkdirSync(join(dir, 'req'), { recursive: true })
  for (const id of (process.env.SPIKE_OFFERS ?? '').split(',').filter(Boolean)) {
    const offer = JSON.parse(readFileSync(join(dir, `offer-${id}.json`), 'utf8'))
    const user = reviewUserPrompt(offer, {
      identification: offer.identification,
      conditionName: CONDITIONS[offer.conditionId] ?? null,
      conditionText: offer.conditionText,
      aspects: offer.aspects
    })
    // max_tokens as in src/main/ai/review.ts
    const body = {
      max_tokens: 6000,
      system: REVIEW_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: user }],
      output_config: { format: JSON.parse(JSON.stringify(zodOutputFormat(TextReviewSchema))) }
    }
    writeFileSync(join(dir, 'req', `review-${id}${tag}.json`), JSON.stringify(body))
  }
})
