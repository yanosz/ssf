import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AiModelId, AiProvider } from '@shared/ai/models'
import { DEFAULT_CONFIG, addToCostTotals, configFromFile } from '@shared/config'
import type { AppConfig } from '@shared/types'
import { writeFileAtomic } from './atomicWrite'

function configFile(): string {
  return join(app.getPath('userData'), 'config.json')
}

export async function loadConfig(): Promise<AppConfig> {
  const file = configFile()
  try {
    return configFromFile(JSON.parse(await fs.readFile(file, 'utf8')))
  } catch (error) {
    // No file yet is the normal first start. A file that cannot be read is kept as a copy
    // before defaults can be saved over it, so the settings are not silently gone.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('config unreadable, starting from defaults', error)
      await fs.copyFile(file, `${file}.broken`).catch(() => undefined)
    }
    return { ...DEFAULT_CONFIG }
  }
}

/**
 * Changes of config.json still in flight. They run one after the other, each on the file as the
 * one before left it, so AI calls finishing side by side never lose a cost (Id 23).
 */
let writing: Promise<unknown> = Promise.resolve()

/**
 * Changes some settings in the file as it is now and returns all of them. A function gets the
 * settings as they are when the change runs.
 */
export function updateConfig(
  change: Partial<AppConfig> | ((config: AppConfig) => Partial<AppConfig>)
): Promise<AppConfig> {
  const done = writing
    .catch(() => undefined)
    .then(async () => {
      const current = await loadConfig()
      const next = { ...current, ...(typeof change === 'function' ? change(current) : change) }
      await writeFileAtomic(configFile(), JSON.stringify(next, null, 2))
      return next
    })
  writing = done
  return done
}

/** The model of every AI task (Ids 33, 37), read on every AI call: a change counts at once. */
export async function loadAiModel(): Promise<AiModelId> {
  return (await loadConfig()).aiModel
}

/** Adds the cost of one AI call to the running total of its provider (Id 23). */
export async function countAiCost(provider: AiProvider, usd: number): Promise<void> {
  if (usd <= 0) return
  await updateConfig((config) => ({
    aiCostTotals: addToCostTotals(config.aiCostTotals, provider, usd, new Date().toISOString())
  }))
}
