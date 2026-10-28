import type { Offer, Picture } from './types'

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif'])

/** True for files the picture folder scanner should pick up. Hidden files are skipped. */
export function isImageFile(fileName: string): boolean {
  if (fileName.startsWith('.')) return false
  const dot = fileName.lastIndexOf('.')
  if (dot < 0) return false
  return IMAGE_EXTENSIONS.has(fileName.slice(dot).toLowerCase())
}

/** How deep the scanner follows subfolders below the picture folder. */
export const MAX_SCAN_DEPTH = 4

/**
 * True for subfolders the scanner descends into. Hidden folders and the derivative/cache folders
 * of camera upload trees (e.g. the macOS Photos library) are skipped so each picture shows once.
 */
export function shouldScanDirectory(dirName: string): boolean {
  if (dirName.startsWith('.')) return false
  const lower = dirName.toLowerCase()
  return !['derivatives', 'thumbnails', 'thumbs', 'cache', 'caches', 'resources'].includes(lower)
}

export function isHeic(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return lower.endsWith('.heic') || lower.endsWith('.heif')
}

/** Newest first; file name as tie breaker so the order is stable. */
export function sortNewestFirst<T extends Pick<Picture, 'modifiedAt' | 'fileName'>>(
  pictures: readonly T[]
): T[] {
  return [...pictures].sort(
    (a, b) => b.modifiedAt.localeCompare(a.modifiedAt) || a.fileName.localeCompare(b.fileName)
  )
}

/** pictureId -> ids of offers that use it. Pictures used nowhere are absent. */
export function usageByPicture(
  offers: readonly Pick<Offer, 'id' | 'pictureIds'>[]
): Map<string, string[]> {
  const usage = new Map<string, string[]>()
  for (const offer of offers) {
    for (const pictureId of offer.pictureIds) {
      const list = usage.get(pictureId) ?? []
      list.push(offer.id)
      usage.set(pictureId, list)
    }
  }
  return usage
}

/** Toggles a picture in the selection; appends at the end when adding. */
export function toggleSelection(selected: readonly string[], pictureId: string): string[] {
  return selected.includes(pictureId)
    ? selected.filter((id) => id !== pictureId)
    : [...selected, pictureId]
}
