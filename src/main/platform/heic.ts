import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

/**
 * Converts a HEIC file to JPEG. macOS ships `sips` which does this natively.
 * On other platforms there is no converter yet; returns false so callers can degrade.
 */
export async function convertHeicToJpeg(source: string, target: string): Promise<boolean> {
  if (process.platform !== 'darwin') return false
  try {
    await execFileAsync('sips', ['-s', 'format', 'jpeg', source, '--out', target])
    return true
  } catch {
    return false
  }
}
