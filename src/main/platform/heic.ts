import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

/**
 * Converts a HEIC file to JPEG, optionally scaled down so its longest side is `maxSide` (much
 * faster than converting all 12 megapixels when only a preview is needed). macOS ships `sips`
 * which does this natively. On other platforms there is no converter yet; returns false so
 * callers can degrade. The JPEG keeps the EXIF orientation of the original.
 */
export async function convertHeicToJpeg(
  source: string,
  target: string,
  maxSide?: number
): Promise<boolean> {
  if (process.platform !== 'darwin') return false
  try {
    const scale = maxSide ? ['-Z', String(maxSide)] : []
    await execFileAsync('sips', ['-s', 'format', 'jpeg', ...scale, source, '--out', target])
    return true
  } catch {
    return false
  }
}
