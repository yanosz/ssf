import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { DEFAULT_CONFIG, configFromFile } from '@shared/config'
import type { AppConfig } from '@shared/types'
import { writeFileAtomic } from './atomicWrite'

function configFile(): string {
  return join(app.getPath('userData'), 'config.json')
}

/** Read on every AI call, so an edit of `models` in the file counts from the next call (Id 37). */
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

export async function saveConfig(config: AppConfig): Promise<void> {
  await writeFileAtomic(configFile(), JSON.stringify(config, null, 2))
}

/** Changes some settings in the file as it is now and returns all of them. */
export async function updateConfig(change: Partial<AppConfig>): Promise<AppConfig> {
  const next = { ...(await loadConfig()), ...change }
  await saveConfig(next)
  return next
}
