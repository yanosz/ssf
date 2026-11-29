import { randomBytes } from 'crypto'
import { promises as fs } from 'fs'
import { dirname } from 'path'

/**
 * Writes a file so that it is always either the old or the new version, never half of one:
 * into a temporary file next to it, then renamed over it. A plain writeFile empties the file
 * first; when the app quit at that moment (the window bounds are saved on close) or a second
 * instance read it, the settings came back empty and were then saved as defaults (2026-11-29:
 * picture folder and seller address lost).
 */
export async function writeFileAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(dirname(file), { recursive: true })
  const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`
  try {
    await fs.writeFile(temp, data)
    await fs.rename(temp, file)
  } catch (error) {
    await fs.rm(temp, { force: true })
    throw error
  }
}
