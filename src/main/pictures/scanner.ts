import { createHash } from 'crypto'
import { promises as fs, watch } from 'fs'
import { join } from 'path'
import { MAX_SCAN_DEPTH, isImageFile, shouldScanDirectory, sortNewestFirst } from '@shared/pictures'
import type { Picture } from '@shared/types'

export function pictureId(path: string): string {
  return createHash('sha1').update(path).digest('hex').slice(0, 16)
}

/**
 * Lists image files in the folder and its subfolders (up to MAX_SCAN_DEPTH), newest first.
 * Subfolders let the app watch a whole camera upload tree (Id 4, Id 21). Unreadable
 * subfolders are skipped, symlinks are not followed.
 */
export async function scanFolder(folder: string): Promise<Picture[]> {
  const pictures: Picture[] = []
  await collect(folder, 0, pictures)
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
