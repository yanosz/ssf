import { safeStorage } from 'electron'
import { promises as fs } from 'fs'
import { writeFileAtomic } from './atomicWrite'

/**
 * JSON files with secrets (API keys, eBay tokens): encrypted with Electron's safeStorage
 * (keychain-backed on macOS), plain UTF-8 where no encryption is available.
 */

/** The file's content; null when it is missing or cannot be decrypted or parsed. */
export async function readEncryptedJson<T>(file: string): Promise<T | null> {
  try {
    const data = await fs.readFile(file)
    const json = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(data)
      : data.toString('utf8')
    return JSON.parse(json) as T
  } catch {
    return null
  }
}

export async function writeEncryptedJson(file: string, value: unknown): Promise<void> {
  const json = JSON.stringify(value)
  const data = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(json)
    : Buffer.from(json, 'utf8')
  await writeFileAtomic(file, data)
}
