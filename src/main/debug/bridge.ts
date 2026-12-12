import { promises as fs, watch, type FSWatcher } from 'fs'
import { basename, dirname, join } from 'path'
import { z } from 'zod'
import type { TokenUsage } from '@shared/ai/cost'
import {
  answerAction,
  bridgeName,
  redactBody,
  redactHeaders,
  type BridgeKind
} from '@shared/debugBridge'
import { MESSAGES } from '@shared/messages'
import type { AiAnswer, AiRequest } from '../ai/client'
import { writeFileAtomic } from '../atomicWrite'
import { ebayEnv } from '../ebay/env'

/**
 * Debug bridge (Id 42), on only when SSF_BRIDGE names a folder: instead of the Anthropic and eBay
 * APIs, an agent in the shell answers. Every call is written to <folder>/pending/<name>.json and
 * waits, without a timeout, for <folder>/answers/<name>.json; then request and answer move to
 * <folder>/done/, where the pictures of the request lie as well. Tokens are blanked out in what
 * is written. An answer's "notes" (the agent's remarks for a later review) are not read.
 */
export function bridgeOn(): boolean {
  return Boolean(process.env.SSF_BRIDGE)
}

interface Dirs {
  pending: string
  answers: string
  done: string
}

async function bridgeDirs(): Promise<Dirs> {
  const root = process.env.SSF_BRIDGE!
  const dirs = {
    pending: join(root, 'pending'),
    answers: join(root, 'answers'),
    done: join(root, 'done')
  }
  for (const dir of Object.values(dirs)) await fs.mkdir(dir, { recursive: true })
  return dirs
}

let seqBase: Promise<number> | undefined
let seqCount = 0

/** The next number, after the highest one already in the bridge folder (a run not cleared). */
async function nextSeq(dirs: Dirs): Promise<number> {
  seqBase ??= Promise.all(Object.values(dirs).map((dir) => fs.readdir(dir))).then((lists) =>
    Math.max(0, ...lists.flat().map((file) => Number(/^(\d+)-/.exec(file)?.[1] ?? 0)))
  )
  const base = await seqBase
  return base + ++seqCount
}

/** Resolves on the next change in the folder, after a second at the latest (polling). */
function changeIn(dir: string): Promise<void> {
  return new Promise((resolve) => {
    let watcher: FSWatcher | undefined
    const done = (): void => {
      clearTimeout(timer)
      watcher?.close()
      resolve()
    }
    const timer = setTimeout(done, 1000)
    try {
      watcher = watch(dir, done)
    } catch {
      // polling only
    }
  })
}

/** Waits for the file to exist and hold valid JSON (the agent may still be writing it). */
async function waitForJson(file: string): Promise<unknown> {
  let complained = false
  for (;;) {
    const text = await fs.readFile(file, 'utf8').catch(() => undefined)
    if (text !== undefined) {
      try {
        return JSON.parse(text)
      } catch {
        if (!complained) console.log(`bridge ${basename(file)}: not valid JSON (yet), waiting`)
        complained = true
      }
    }
    await changeIn(dirname(file))
  }
}

/**
 * Writes the request, waits for the answer, files both under done/ and returns the answer, or
 * throws with the answer's error. `record` writes attachments into the done folder.
 */
async function ask(
  kind: BridgeKind,
  what: string,
  formats: string[],
  record: (name: string, doneDir: string) => Promise<unknown>
): Promise<Record<string, unknown>> {
  const dirs = await bridgeDirs()
  const name = bridgeName(await nextSeq(dirs), kind, what)
  const pendingFile = join(dirs.pending, `${name}.json`)
  const answerTo = join(dirs.answers, `${name}.json`)
  const request = await record(name, dirs.done)
  await writeFileAtomic(
    pendingFile,
    JSON.stringify({ kind, what, answerTo, formats, request }, null, 2) + '\n'
  )
  console.log(`bridge ${name} written, waiting for ${answerTo}`)
  const startedAt = Date.now()
  const answer = await waitForJson(answerTo)
  await fs.rename(pendingFile, join(dirs.done, `${name}.json`))
  await fs.rename(answerTo, join(dirs.done, `${name}.answer.json`))
  const action = answerAction(answer, kind)
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(
    `bridge ${name} answered${action.do === 'fail' ? ' with an error' : ''}, ${seconds} s`
  )
  if (action.do === 'fail') throw new Error(action.message)
  return answer as Record<string, unknown>
}

function extension(mediaType: string): string {
  const known: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'application/pdf': 'pdf'
  }
  return known[mediaType] ?? 'bin'
}

/**
 * A copy of the messages with every base64 source written to a file in the done folder and
 * replaced by {"file": path, "media_type": ...}, so the agent can open the pictures.
 */
async function withFiles(messages: unknown, name: string, doneDir: string): Promise<unknown> {
  let count = 0
  const walk = async (value: unknown): Promise<unknown> => {
    if (Array.isArray(value)) return Promise.all(value.map(walk))
    if (!value || typeof value !== 'object') return value
    const fields = value as Record<string, unknown>
    if (fields.type === 'base64' && typeof fields.data === 'string') {
      const mediaType = String(fields.media_type ?? '')
      const prefix = mediaType.startsWith('image/') ? 'img' : 'file'
      const file = join(doneDir, `${name}.${prefix}${++count}.${extension(mediaType)}`)
      await fs.writeFile(file, Buffer.from(fields.data, 'base64'))
      return { file, media_type: mediaType }
    }
    const entries = await Promise.all(
      Object.entries(fields).map(async ([key, inner]) => [key, await walk(inner)] as const)
    )
    return Object.fromEntries(entries)
  }
  return walk(messages)
}

const WRITE_HINT = 'Write the answer to a temporary name in answers/, then mv it to answerTo.'
const NOTES_HINT =
  'Any answer may add "notes": "<text>" or [...]: what was unclear in the prompt, a schema that forced an awkward answer, missing context, a call that seemed redundant. The app ignores it; it stays in done/ for review.'

const AI_FORMATS = [
  '{"output": <object matching request.outputSchema>}: the app takes it as the model\'s answer; one that does not fit the schema is an unusable answer',
  '{"error": "<text>"}: the call fails with this text',
  'Pictures in request.messages are files: {"file": "<path>"}.',
  NOTES_HINT,
  WRITE_HINT
]

const ZERO_USAGE: TokenUsage = { input_tokens: 0, output_tokens: 0 }

/** An AI request answered by the agent instead of the Anthropic API. */
export async function bridgedAi<S extends z.ZodType>(
  request: AiRequest<S>
): Promise<AiAnswer<z.infer<S> | null>> {
  const answer = await ask('ai', request.what, AI_FORMATS, async (name, doneDir) => ({
    model: request.model,
    effort: request.effort,
    maxTokens: request.maxTokens,
    optional: request.optional ?? false,
    system: request.system,
    messages: await withFiles(request.messages, name, doneDir),
    // what the answer is checked against (the model gets a stricter variant without enums)
    outputSchema: z.toJSONSchema(request.schema, { io: 'input', unrepresentable: 'any' })
  }))
  const parsed = request.schema.safeParse(answer.output)
  if (parsed.success) return { output: parsed.data, usage: ZERO_USAGE }
  console.log(`bridge ${request.what}: output does not fit the schema`, parsed.error.message)
  if (!request.optional) {
    throw new Error(MESSAGES[request.lang ?? 'de'].noUsableAnswer('debug-bridge'))
  }
  return { output: null, usage: ZERO_USAGE }
}

/** A request body as written: text with tokens blanked out, picture parts as files. */
async function bodyRecord(body: unknown, name: string, doneDir: string): Promise<unknown> {
  if (body === undefined || body === null) return null
  if (typeof body === 'string' || body instanceof URLSearchParams) return redactBody(String(body))
  if (!(body instanceof FormData)) return String(body)
  const parts: unknown[] = []
  let count = 0
  for (const [field, value] of body.entries()) {
    if (typeof value === 'string') parts.push({ field, value })
    else if (value.type.startsWith('image/')) {
      const file = join(doneDir, `${name}.img${++count}.${extension(value.type)}`)
      await fs.writeFile(file, Buffer.from(await value.arrayBuffer()))
      parts.push({ field, type: value.type, file })
    } else parts.push({ field, type: value.type, text: redactBody(await value.text()) })
  }
  return { multipart: parts }
}

/** The agent's eBay answer as an HTTP response, so the call sites stay as they are. */
function responseFrom(answer: Record<string, unknown>): Response {
  const status = answer.status as number
  const headers = new Headers((answer.headers as Record<string, string> | undefined) ?? {})
  let body: string | null = null
  if (typeof answer.body === 'string') body = answer.body
  else if (answer.body !== undefined && answer.body !== null) {
    body = JSON.stringify(answer.body)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json')
  }
  // statuses that cannot carry a body
  if ([101, 204, 205, 304].includes(status)) body = null
  return new Response(body, { status, headers })
}

const EBAY_FORMATS = [
  '{"status": 200, "body": "<text>" or <JSON>, "headers"?: {...}}: the app gets this as eBay\'s HTTP response (Trading calls answer XML, REST and token calls JSON)',
  '{"error": "<text>"}: the call fails with this text',
  NOTES_HINT,
  WRITE_HINT
]

/**
 * fetch for the eBay calls: plain fetch without the bridge, the agent's answer with it. `what`
 * names the call: the Trading call name, "token", "media-upload" or the REST path.
 */
export async function bridgedFetch(
  what: string,
  url: string | URL,
  init: RequestInit = {}
): Promise<Response> {
  if (!bridgeOn()) return fetch(url, init)
  const answer = await ask('ebay', what, EBAY_FORMATS, async (name, doneDir) => ({
    env: ebayEnv(),
    method: init.method ?? 'GET',
    url: String(url),
    headers: redactHeaders(Object.fromEntries(new Headers(init.headers))),
    body: await bodyRecord(init.body, name, doneDir)
  }))
  return responseFrom(answer)
}
