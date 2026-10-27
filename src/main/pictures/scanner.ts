import { createHash } from 'crypto'
import { promises as fs, watch } from 'fs'
import { join } from 'path'
import { isImageFile, sortNewestFirst } from '@shared/pictures'
import type { Picture } from '@shared/types'

export function pictureId(path: string): string {
  return createHash('sha1').update(path).digest('hex').slice(0, 16)
}

/** Lists image files directly inside the folder (not recursive), newest first. */
export async function scanFolder(folder: string): Promise<Picture[]> {
  const entries = await fs.readdir(folder, { withFileTypes: true })
  const pictures: Picture[] = []
  for (const entry of entries) {
    if (!entry.isFile() || !isImageFile(entry.name)) continue
    const path = join(folder, entry.name)
    const stat = await fs.stat(path)
    pictures.push({
      id: pictureId(path),
      path,
      fileName: entry.name,
      modifiedAt: stat.mtime.toISOString(),
      sizeBytes: stat.size
    })
  }
  return sortNewestFirst(pictures)
}

/** Calls onChange (debounced) whenever something in the folder changes. Returns a stop function. */
export function watchFolder(folder: string, onChange: () => void): () => void {
  let timer: NodeJS.Timeout | undefined
  const watcher = watch(folder, { persistent: false }, () => {
    clearTimeout(timer)
    timer = setTimeout(onChange, 500)
  })
  watcher.on('error', () => undefined)
  return () => {
    clearTimeout(timer)
    watcher.close()
  }
}
