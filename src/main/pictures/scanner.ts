import { createHash } from 'crypto'
import { promises as fs, watch } from 'fs'
import { join } from 'path'
import { MAX_SCAN_DEPTH, isImageFile, shouldScanDirectory, sortNewestFirst } from '@shared/pictures'
import type { Picture } from '@shared/types'
import { captureDates } from '../platform/captureDate'

export function pictureId(path: string): string {
  return createHash('sha1').update(path).digest('hex').slice(0, 16)
}

/**
 * Capture dates already read, keyed by path and file modification time (null: the picture has
 * none). The folder is rescanned on every change, e.g. hundreds of times while iCloud downloads.
 */
let knownCaptureDates = new Map<string, string | null>()

/**
 * Lists image files in the folder and its subfolders (up to MAX_SCAN_DEPTH), newest first by
 * capture date. Subfolders let the app watch a whole camera upload tree (Id 4, Id 21).
 * Unreadable subfolders are skipped, symlinks are not followed. Without readCaptureDates the
 * file date counts: phone uploads (Id 29) sort by arrival, so they always show at the top.
 */
export async function scanFolder(
  folder: string,
  { readCaptureDates = true }: { readCaptureDates?: boolean } = {}
): Promise<Picture[]> {
  const pictures: Picture[] = []
  await collect(folder, 0, pictures)
  if (!readCaptureDates) return sortNewestFirst(pictures)
  const key = (picture: Picture): string => `${picture.path}|${picture.modifiedAt}`
  const unknown = pictures.filter((picture) => !knownCaptureDates.has(key(picture)))
  const read = await captureDates(unknown.map((picture) => picture.path))
  const known = new Map<string, string | null>()
  for (const picture of pictures) {
    const taken = knownCaptureDates.has(key(picture))
      ? knownCaptureDates.get(key(picture))
      : read.get(picture.path)
    known.set(key(picture), taken ?? null)
    if (taken) picture.takenAt = taken
  }
  knownCaptureDates = known
  return sortNewestFirst(pictures)
}

async function collect(dir: string, depth: number, out: Picture[]): Promise<void> {
  let entries: import('fs').Dirent[]
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (depth === 0) throw error
    return
  }
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (depth < MAX_SCAN_DEPTH && shouldScanDirectory(entry.name)) {
        await collect(path, depth + 1, out)
      }
      continue
    }
    if (!entry.isFile() || !isImageFile(entry.name)) continue
    try {
      const stat = await fs.stat(path)
      out.push({
        id: pictureId(path),
        path,
        fileName: entry.name,
        modifiedAt: stat.mtime.toISOString(),
        // replaced by the capture date in scanFolder where the picture has one
        takenAt: stat.mtime.toISOString(),
        sizeBytes: stat.size
      })
    } catch {
      // vanished between readdir and stat (e.g. iCloud placeholder swap); skip
    }
  }
}

/**
 * Calls onChange (debounced) whenever something in the folder tree changes. Returns a stop
 * function. Recursive watching uses FSEvents on macOS and inotify on Linux (Node >= 20).
 */
export function watchFolder(folder: string, onChange: () => void): () => void {
  let timer: NodeJS.Timeout | undefined
  const watcher = watch(folder, { persistent: false, recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(onChange, 500)
  })
  watcher.on('error', () => undefined)
  return () => {
    clearTimeout(timer)
    watcher.close()
  }
}
