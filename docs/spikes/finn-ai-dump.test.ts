/*
 * Writes the request bodies of a finn.no offer's AI calls (docs/reqs.txt Id 40) exactly as the
 * app builds them (prompt, schema, pictures), without model and effort, for ai-latency.sh. Used
 * to judge the Norwegian draft, review and price on real offers (docs/spikes/finn-ai.md). Not
 * part of `pnpm test`; run it with its own config:
 *   SPIKE_DIR=<dir> SPIKE_OFFERS=<id8>,<id8> [SPIKE_TAG=v2] pnpm exec vitest run \
 *     --config docs/spikes/ai-latency.vitest.config.mts finn-ai
 * Input per offer, in <dir>:
 * - offer-<id8>.json: a copy of the offer file (its barcode check is used);
 * - img-<id8>/*.jpg: its pictures as the app sends them, in order (see ai-latency.md);
 * - finn-<id8>.json: what Jan would enter for finn.no, { "conditionId": "1".."5",
 *   "conditionText": "…", "feedback": ["…", …] (corrections in Norwegian, one per round) }.
 * Output in <dir>/req/, each body written once its input is there:
 * - finn-draft-<id8>: the first draft round;
 * - finn-draft<n+1>-<id8>: the n-th correction round, from finn-draft1-<id8>.json …
 *   finn-draft<n>-<id8>.json (the parsed answers of the rounds before) and the n-th feedback;
 * - finn-review-<id8>, finn-price-<id8>, finn-pictures-<id8>: from finn-final-<id8>.json (the
 *   parsed answer of the last round).
 * A tag names the bodies <name>-<tag>, to compare prompts.
 */
import { test } from 'vitest'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { z } from 'zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { draftMessages, type DraftRound } from '@shared/ai/draft'
import {
  FINN_DRAFT_SYSTEM_PROMPT,
  FINN_DRAFT_TURNS,
  FinnDraftSchema,
  itemDraftFromFinn,
  type FinnDraft
} from '@shared/ai/finnDraft'
import { FINN_PRICE_SYSTEM_PROMPT, NokPriceSchema, finnPriceUserPrompt } from '@shared/ai/finnPrice'
import {
  FINN_REVIEW_SYSTEM_PROMPT,
  FinnTextReviewSchema,
  finnReviewUserPrompt
} from '@shared/ai/finnReview'
import { PICTURES_SYSTEM_PROMPT, PictureSetSchema, picturesUserPrompt } from '@shared/ai/pictures'
import { FINN_CONDITIONS } from '@shared/finn'
import type { BarcodeCheck } from '@shared/types'

const dir = process.env.SPIKE_DIR ?? ''
const tag = process.env.SPIKE_TAG ? `-${process.env.SPIKE_TAG}` : ''
const format = (schema: z.ZodType): unknown => JSON.parse(JSON.stringify(zodOutputFormat(schema)))
const out = (name: string, body: unknown): void =>
  writeFileSync(join(dir, 'req', `${name}${tag}.json`), JSON.stringify(body))
const read = <T>(name: string): T => JSON.parse(readFileSync(join(dir, name), 'utf8'))

/** What Jan would enter for the offer on finn.no. */
interface FinnInput {
  conditionId: string
  conditionText: string
  feedback?: string[]
}

test('dump finn.no request bodies', () => {
  mkdirSync(join(dir, 'req'), { recursive: true })
  for (const id of (process.env.SPIKE_OFFERS ?? '').split(',').filter(Boolean)) {
    const imgDir = join(dir, `img-${id}`)
    const images = readdirSync(imgDir)
      .sort()
      .map((f) => readFileSync(join(imgDir, f)).toString('base64'))
    const offer = read<{ barcodeCheck?: BarcodeCheck | null }>(`offer-${id}.json`)
    const finn = read<FinnInput>(`finn-${id}.json`)
    const barcode = offer.barcodeCheck ?? null
    // limits as in src/main/ai/*.ts
    const draftBody = (rounds: DraftRound[], input: { feedback: string } | null): unknown => ({
      max_tokens: 8000,
      system: FINN_DRAFT_SYSTEM_PROMPT,
      messages: draftMessages(images, rounds, input, barcode, FINN_DRAFT_TURNS),
      output_config: { format: format(FinnDraftSchema) }
    })
    out(`finn-draft-${id}`, draftBody([], null))
    const feedback = finn.feedback ?? []
    const rounds: DraftRound[] = []
    for (let n = 1; n <= feedback.length; n++) {
      if (!existsSync(join(dir, `finn-draft${n}-${id}.json`))) break
      rounds.push({
        createdAt: '',
        feedback: n === 1 ? null : feedback[n - 2],
        pageUrl: null,
        draft: itemDraftFromFinn(read<FinnDraft>(`finn-draft${n}-${id}.json`))
      })
      out(`finn-draft${n + 1}-${id}`, draftBody(rounds, { feedback: feedback[n - 1] }))
    }
    if (!existsSync(join(dir, `finn-final-${id}.json`))) continue
    const final = itemDraftFromFinn(read<FinnDraft>(`finn-final-${id}.json`))
    const conditionName = FINN_CONDITIONS.find((c) => c.id === finn.conditionId)?.name ?? null
    out(`finn-review-${id}`, {
      max_tokens: 6000,
      system: FINN_REVIEW_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: finnReviewUserPrompt(final, {
            identification: final.identification,
            conditionName,
            conditionText: finn.conditionText
          })
        }
      ],
      output_config: { format: format(FinnTextReviewSchema) }
    })
    out(`finn-price-${id}`, {
      max_tokens: 4000,
      system: FINN_PRICE_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: finnPriceUserPrompt(
            { ...final, conditionText: finn.conditionText },
            conditionName
          )
        }
      ],
      output_config: { format: format(NokPriceSchema) }
    })
    out(`finn-pictures-${id}`, {
      max_tokens: 8000,
      system: PICTURES_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((data) => ({
              type: 'image',
              source: { type: 'base64', media_type: 'image/jpeg', data }
            })),
            { type: 'text', text: picturesUserPrompt(images.length, final.title, 'nb') }
          ]
        }
      ],
      output_config: { format: format(PictureSetSchema) }
    })
  }
})
