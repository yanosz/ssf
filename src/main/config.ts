import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { DEFAULT_AI_MODELS, resolveAiModels } from '@shared/ai/models'
import type { AppConfig } from '@shared/types'
import { writeFileAtomic } from './atomicWrite'

const DEFAULT_CONFIG: AppConfig = {
  pictureFolder: null,
  lastDurationDays: 7,
  lastBestOffer: false,
  lastShipByDate: null,
  languageToolUrl: null,
  seller: { postalCode: '', city: '' },
  windowBounds: null,
  phoneUploadToken: null,
  aiModels: DEFAULT_AI_MODELS
}

function configFile(): string {
  return join(app.getPath('userData'), 'config.json')
}

export async function loadConfig(): Promise<AppConfig> {
  const file = configFile()
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8')) as Partial<AppConfig>
    return { ...DEFAULT_CONFIG, ...raw, aiModels: resolveAiModels(raw.aiModels) }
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
