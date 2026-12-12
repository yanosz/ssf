import { app } from 'electron'
import { join } from 'path'
import type { SecretsStatus } from '@shared/types'
import { readEncryptedJson, writeEncryptedJson } from './encryptedFile'

/**
 * API keys for the packaged app (Id 15): entered in Einstellungen, stored encrypted with
 * Electron's safeStorage (keychain-backed on macOS). Values from the environment (.env in
 * development) win over stored ones. Never logged.
 */
const SECRET_KEYS = [
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'EBAY_ENV',
  'EBAY_SANDBOX_CLIENT_ID',
  'EBAY_SANDBOX_CLIENT_SECRET',
  'EBAY_SANDBOX_RUNAME',
  'EBAY_PROD_CLIENT_ID',
  'EBAY_PROD_CLIENT_SECRET',
  'EBAY_PROD_RUNAME'
] as const
type SecretKey = (typeof SECRET_KEYS)[number]

const fromEnv = new Set<string>()

function file(): string {
  return join(app.getPath('userData'), 'secrets.bin')
}

async function readStored(): Promise<Partial<Record<SecretKey, string>>> {
  return (await readEncryptedJson<Partial<Record<SecretKey, string>>>(file())) ?? {}
}

/** Call once at startup after the environment is loaded: stored secrets fill the gaps. */
export async function applyStoredSecrets(): Promise<void> {
  for (const key of SECRET_KEYS) if (process.env[key]) fromEnv.add(key)
  const stored = await readStored()
  for (const key of SECRET_KEYS) {
    if (!process.env[key] && stored[key]) process.env[key] = stored[key]
  }
}

export async function secretsStatus(): Promise<SecretsStatus> {
  const stored = await readStored()
  const status = {} as SecretsStatus
  for (const key of SECRET_KEYS) {
    status[key] = fromEnv.has(key)
      ? 'env'
      : stored[key]
        ? 'stored'
        : process.env[key]
          ? 'stored'
          : 'missing'
  }
  return status
}

/** Saves the given keys (empty string removes one) and applies them right away. */
export async function saveSecrets(
  values: Partial<Record<SecretKey, string>>
): Promise<SecretsStatus> {
  const stored = await readStored()
  for (const key of SECRET_KEYS) {
    const value = values[key]
    if (value === undefined) continue
    if (value.trim()) stored[key] = value.trim()
    else delete stored[key]
    if (!fromEnv.has(key)) {
      if (value.trim()) process.env[key] = value.trim()
      else delete process.env[key]
    }
  }
  await writeEncryptedJson(file(), stored)
  return secretsStatus()
}
