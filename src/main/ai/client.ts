import Anthropic from '@anthropic-ai/sdk'
import type { TokenUsage } from '@shared/ai/cost'
import { apiModelParams, type AiModelId } from '@shared/ai/models'

export function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).')
  }
  return new Anthropic()
}

/** Model and speed of a request for a model id of the app (Id 37); every AI call uses this. */
export const modelParams = apiModelParams

/** One log line per AI call: what, model, seconds, input and output tokens. */
export function logUsage(
  what: string,
  model: AiModelId,
  startedAt: number,
  usage: TokenUsage
): void {
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(`ai ${what}`, model, `${seconds} s`, usage.input_tokens, usage.output_tokens)
}
