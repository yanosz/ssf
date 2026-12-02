import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { DEFAULT_AI_MODELS, resolveAiModels, type AiModels } from '@shared/ai/models'

/**
 * The model per AI task from ai-models.json in the repo root (Id 37), read on every AI call so
 * an edit counts from the next call. No file gives the defaults; a broken one too, logged.
 */
export async function loadAiModels(): Promise<AiModels> {
  const file = join(app.getAppPath(), 'ai-models.json')
  try {
    return resolveAiModels(JSON.parse(await fs.readFile(file, 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`ai-models.json unreadable, using the default models: ${String(error)}`)
    }
    return { ...DEFAULT_AI_MODELS }
  }
}
