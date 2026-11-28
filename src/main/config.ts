import { app } from 'electron'
import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import type { AppConfig } from '@shared/types'

const DEFAULT_CONFIG: AppConfig = {
  pictureFolder: null,
  lastDurationDays: 7,
  lastShipByDate: null,
  languageToolUrl: null,
  seller: { postalCode: '', city: '' },
  ebaySetup: null,
  windowBounds: null,
  phoneUploadToken: null
}

function configFile(): string {
  return join(app.getPath('userData'), 'config.json')
}

export async function loadConfig(): Promise<AppConfig> {
  try {
    const raw = JSON.parse(await fs.readFile(configFile(), 'utf8')) as Partial<AppConfig>
    return { ...DEFAULT_CONFIG, ...raw }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

export async function saveConfig(config: AppConfig): Promise<void> {
  const file = configFile()
  await fs.mkdir(dirname(file), { recursive: true })
  await fs.writeFile(file, JSON.stringify(config, null, 2))
}
