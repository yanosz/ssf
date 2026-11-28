import { execFile } from 'child_process'
import { promisify } from 'util'
import { parseCaptureDates } from '@shared/pictures'

const execFileAsync = promisify(execFile)
/** Paths per `sips` call; keeps the command line far below the macOS argument limit. */
const BATCH = 200

/**
 * When the pictures were taken, read from their metadata: path -> ISO 8601. Files without a
 * capture date (screenshots, saved PNGs) are absent. macOS ships `sips`, which reads about 500
 * files per second; on other platforms there is no reader, the map stays empty and callers fall
 * back to the file date.
 */
export async function captureDates(paths: readonly string[]): Promise<Map<string, string>> {
  const dates = new Map<string, string>()
  if (process.platform !== 'darwin') return dates
  for (let start = 0; start < paths.length; start += BATCH) {
    let output: string
    try {
      const result = await execFileAsync(
        'sips',
        ['-g', 'creation', ...paths.slice(start, start + BATCH)],
        { maxBuffer: 16 * 1024 * 1024 }
      )
      output = result.stdout
    } catch (error) {
      // sips reports what it could read even when it fails on a file
      output = String((error as { stdout?: unknown }).stdout ?? '')
    }
    for (const [path, local] of parseCaptureDates(output)) {
      // the camera's local time, read as this Mac's local time
      const taken = new Date(local)
      if (!Number.isNaN(taken.getTime())) dates.set(path, taken.toISOString())
    }
  }
  return dates
}
