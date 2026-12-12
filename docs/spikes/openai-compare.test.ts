/*
 * Replays recorded AI requests against several models and writes a markdown report: per request
 * and model the answer, seconds, tokens and USD, answers side by side (docs/reqs.txt Ids 33, 37).
 * Makes real, paid API calls. Not part of `pnpm test`; run it with its own config:
 *   [SPIKE_RUNS=<dir>] [SPIKE_MODELS=claude-opus-5-5,gpt-6.3-astra,gpt-6.2-sol] \
 *   [SPIKE_OUT=docs/spikes/openai-compare.md] \
 *     pnpm exec vitest run --config docs/spikes/openai-compare.vitest.config.mts
 * Keys from .env (ANTHROPIC_API_KEY, OPENAI_API_KEY).
 * Input: the debug run's recordings <runs>/<run>/done/<n>-ai-<what>.json (request with model,
 * effort, maxTokens, system, messages with {"file": ...} for pictures that lie next to it, and
 * outputSchema). Each request is answered by the app's own provider calls (src/main/ai/
 * anthropic.ts, openai.ts) with the zod schema whose JSON schema equals the recorded
 * outputSchema; a request whose schema matches none of them is listed as skipped.
 */
import { test } from 'vitest'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { basename, dirname, join } from 'path'
import { isDeepStrictEqual } from 'util'
import { z } from 'zod'
import type Anthropic from '@anthropic-ai/sdk'
import { AspectFillSchema } from '@shared/ai/aspects'
import { costUsd, type TokenUsage } from '@shared/ai/cost'
import { ItemDraftSchema } from '@shared/ai/draft'
import { FinnDraftSchema } from '@shared/ai/finnDraft'
import { NokPriceSchema } from '@shared/ai/finnPrice'
import { FinnTextReviewSchema } from '@shared/ai/finnReview'
import { AI_MODELS, aiProvider, type AiModelId } from '@shared/ai/models'
import { PictureSetSchema } from '@shared/ai/pictures'
import { TextReviewSchema } from '@shared/ai/review'
import { askAnthropic } from '../../src/main/ai/anthropic'
import type { AiRequest, ProviderAnswer } from '../../src/main/ai/client'
import { askOpenAi } from '../../src/main/ai/openai'

const RUNS = process.env.SPIKE_RUNS ?? '/Users/jan/src/ssf/debug-run/runs'
const OUT = process.env.SPIKE_OUT ?? 'docs/spikes/openai-compare.md'
const MODELS = (process.env.SPIKE_MODELS ?? 'claude-opus-5-5,gpt-6.3-astra,gpt-6.2-sol')
  .split(',')
  .filter(Boolean) as AiModelId[]

/** The app's schemas a recorded outputSchema can come from. */
const SCHEMAS: Record<string, z.ZodType> = {
  ItemDraftSchema,
  FinnDraftSchema,
  AspectFillSchema,
  PictureSetSchema,
  TextReviewSchema,
  FinnTextReviewSchema,
  NokPriceSchema
}

interface Recorded {
  file: string
  what: string
  model: string
  effort: 'low' | 'medium'
  maxTokens: number
  system: string
  messages: Anthropic.MessageParam[]
  outputSchema: unknown
  /** What the debug run's agent answered (the bridge's .answer.json), not an API answer. */
  recordedOutput?: unknown
}

interface Result {
  model: AiModelId
  seconds: number
  answer?: ProviderAnswer<unknown>
  error?: string
}

/** The recording's schema as the bridge wrote it, to find the zod schema it came from. */
function schemaFor(outputSchema: unknown): [string, z.ZodType] | undefined {
  return Object.entries(SCHEMAS).find(([, schema]) =>
    isDeepStrictEqual(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }), outputSchema)
  )
}

/** Pictures back as base64 blocks, read from the file next to the recording. */
function withPictures(value: unknown, dir: string): unknown {
  if (Array.isArray(value)) return value.map((inner) => withPictures(inner, dir))
  if (!value || typeof value !== 'object') return value
  const fields = value as Record<string, unknown>
  if (typeof fields.file === 'string' && typeof fields.media_type === 'string') {
    const data = readFileSync(join(dir, basename(fields.file))).toString('base64')
    return { type: 'base64', media_type: fields.media_type, data }
  }
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, withPictures(v, dir)]))
}

function recordings(): Recorded[] {
  if (!existsSync(RUNS)) return []
  return readdirSync(RUNS)
    .sort()
    .flatMap((run) => {
      const done = join(RUNS, run, 'done')
      if (!existsSync(done)) return []
      return readdirSync(done)
        .filter((name) => /^\d+-ai-.+\.json$/.test(name) && !name.endsWith('.answer.json'))
        .sort()
        .map((name) => {
          const file = join(done, name)
          const { what, request } = JSON.parse(readFileSync(file, 'utf8'))
          const answerFile = file.replace(/\.json$/, '.answer.json')
          const recordedOutput = existsSync(answerFile)
            ? JSON.parse(readFileSync(answerFile, 'utf8')).output
            : undefined
          return {
            file,
            what,
            ...request,
            messages: withPictures(request.messages, dirname(file)),
            recordedOutput
          } as Recorded
        })
    })
}

function promptTokens(usage: TokenUsage): number {
  return (
    usage.input_tokens +
    (usage.cache_creation_input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0)
  )
}

async function answer(recorded: Recorded, schema: z.ZodType, model: AiModelId): Promise<Result> {
  const request: AiRequest<z.ZodType> = {
    what: recorded.what,
    model,
    effort: recorded.effort,
    maxTokens: recorded.maxTokens,
    system: recorded.system,
    messages: recorded.messages,
    schema,
    // a miss comes back as null with its raw text instead of failing
    optional: true
  }
  const startedAt = Date.now()
  try {
    const ask = aiProvider(model) === 'openai' ? askOpenAi : askAnthropic
    const result = await ask(request)
    return { model, seconds: (Date.now() - startedAt) / 1000, answer: result }
  } catch (error) {
    return { model, seconds: (Date.now() - startedAt) / 1000, error: String(error) }
  }
}

const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>') || ' '

/** One field of an answer for a table cell: strings as they are, list items one per line. */
function fieldText(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map((item) => `• ${typeof item === 'string' ? item : JSON.stringify(item)}`)
      .join('\n')
  }
  return JSON.stringify(value)
}

function status(result: Result): string {
  if (result.error) return `Fehler: ${result.error.slice(0, 200)}`
  if (result.answer!.output === null) return `Schema verfehlt (${result.answer!.stopReason})`
  return 'ok'
}

function report(rows: { recorded: Recorded; schemaName?: string; results: Result[] }[]): string {
  const date = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const out: string[] = [
    '# OpenAI against Opus on recorded requests (Ids 33, 37)',
    '',
    `Run ${date} UTC by docs/spikes/openai-compare.test.ts on the debug run's recordings`,
    `(${process.env.SPIKE_RUNS ? RUNS : 'debug-run/runs'}). Models: ${MODELS.join(', ')}. Every request ran once per model, all calls at the`,
    'same time (seconds include the network and are a single sample). Cost at the list prices in',
    'src/shared/ai/models.ts (OpenAI read 2026-12-12). Input tokens are the whole prompt.',
    'The column "recorded" is what the debug run\'s agent (Claude Code in the shell, Id 42)',
    'answered when the request was recorded: a reference, not an API answer.',
    '',
    '**A handful of requests is no verdict on quality.** Id 37 asks for a comparison on real',
    'offers before a task changes model; these answers are for Jan to read side by side.',
    '',
    '## Summary',
    '',
    '| Request | Model | Seconds | Input tokens | Output tokens | USD | Answer |',
    '| --- | --- | ---: | ---: | ---: | ---: | --- |'
  ]
  for (const { recorded, results } of rows) {
    const name = `${basename(dirname(dirname(recorded.file)))}/${basename(recorded.file)}`
    for (const result of results) {
      const usage = result.answer?.usage
      out.push(
        `| ${name} | ${result.model} | ${result.seconds.toFixed(1)} | ${usage ? promptTokens(usage) : ''} | ${usage?.output_tokens ?? ''} | ${usage ? costUsd(usage, result.model).toFixed(4) : ''} | ${cell(status(result))} |`
      )
    }
  }
  for (const { recorded, schemaName, results } of rows) {
    const name = `${basename(dirname(dirname(recorded.file)))}/${basename(recorded.file)}`
    out.push('', `## ${name}`, '')
    const pictures = JSON.stringify(recorded.messages).split('"type":"image"').length - 1
    out.push(
      `Task \`${recorded.what}\`, effort ${recorded.effort}, max ${recorded.maxTokens} tokens, ` +
        `${recorded.messages.length} message(s), ${pictures} picture(s), schema ${schemaName ?? 'unknown'}.`,
      ''
    )
    if (!schemaName) {
      out.push('Skipped: the recorded outputSchema matches none of the app schemas.')
      continue
    }
    const last = recorded.messages[recorded.messages.length - 1]
    const asked =
      typeof last.content === 'string'
        ? last.content
        : last.content.map((block) => (block.type === 'text' ? block.text : '')).join(' ')
    out.push(`Last message: ${cell(asked.length > 600 ? `${asked.slice(0, 600)} …` : asked)}`, '')
    const outputs = [
      ...results.map((result) => ({ name: result.model, output: result.answer?.output })),
      ...(recorded.recordedOutput === undefined
        ? []
        : [{ name: 'recorded', output: recorded.recordedOutput }])
    ]
    const fields = [
      ...new Set(
        outputs.flatMap(({ output }) =>
          output && typeof output === 'object' ? Object.keys(output) : []
        )
      )
    ]
    out.push(`| Field | ${outputs.map((o) => o.name).join(' | ')} |`)
    out.push(`| --- | ${outputs.map(() => '---').join(' | ')} |`)
    for (const field of fields) {
      const values = outputs.map(({ output }) =>
        cell(fieldText((output as Record<string, unknown> | null | undefined)?.[field]))
      )
      out.push(`| ${field} | ${values.join(' | ')} |`)
    }
    for (const result of results.filter((r) => r.error || r.answer?.output === null)) {
      out.push('', `${result.model}: ${status(result)}`)
      if (result.answer?.text) out.push('', '```', result.answer.text.slice(0, 4000), '```')
    }
  }
  return out.join('\n') + '\n'
}

test('compare models on recorded requests', { timeout: 15 * 60_000 }, async () => {
  if (existsSync('.env')) process.loadEnvFile('.env')
  const unknown = MODELS.filter((model) => !AI_MODELS.some((known) => known.id === model))
  if (unknown.length) throw new Error(`unknown models: ${unknown.join(', ')}`)
  const rows = await Promise.all(
    recordings().map(async (recorded) => {
      const found = schemaFor(recorded.outputSchema)
      if (!found) return { recorded, results: [] }
      const [schemaName, schema] = found
      const results = await Promise.all(MODELS.map((model) => answer(recorded, schema, model)))
      return { recorded, schemaName, results }
    })
  )
  writeFileSync(OUT, report(rows))
  console.log(`report: ${OUT}, ${rows.length} requests`)
})
