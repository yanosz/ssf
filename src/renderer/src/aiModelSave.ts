import type { AiModelId, AiTask } from '@shared/ai/models'
import type { AppConfig } from '@shared/types'
import { api } from './api'

/** The model choices on their way to the config, one after the other. */
let saving: Promise<unknown> = Promise.resolve()

/** Saves a model choice (Id 33); a slower earlier click never wins over a later one. */
export function saveAiModel(
  task: AiTask,
  model: AiModelId,
  onConfig: (c: AppConfig) => void
): void {
  saving = saving
    .then(() => api.setAiModel(task, model))
    .then(onConfig)
    .catch(() => undefined)
}

/** Resolves once the model I clicked last is saved, so the next AI call runs on it (Id 35). */
export function modelChoiceSaved(): Promise<unknown> {
  return saving
}
