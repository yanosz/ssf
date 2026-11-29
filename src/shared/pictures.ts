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

/**
 * How many pictures the picture pane shows before "Ältere Bilder anzeigen". An offer uses the
 * handful taken last; 200 at once froze the window while their previews were made.
 */
export const PICTURE_PAGE_SIZE = 20

/**
 * The newest `limit` pictures plus every selected one, in the given (newest first) order, so a
 * whole camera roll does not render at once but an offer's own pictures never disappear.
 */
export function visiblePictures<T extends Pick<Picture, 'id'>>(
  pictures: readonly T[],
  selected: readonly string[],
  limit: number
): T[] {
  return pictures.filter((picture, index) => index < limit || selected.includes(picture.id))
}

/**
 * The macOS Photos library among the entries of ~/Pictures, or null. Its on-disk name is
 * localised ("Photos Library.photoslibrary", "Fotos-Mediathek.photoslibrary").
 */
export function findPhotosLibrary(entryNames: readonly string[]): string | null {
  return [...entryNames].sort().find((name) => name.endsWith('.photoslibrary')) ?? null
}

/** Plain German explanation for a failed scan of the picture folder (Id 22, Id 25). */
export function scanErrorText(code: string | undefined): string {
  if (code === 'ENOENT') return 'Den Ordner gibt es nicht (mehr). Bitte neu wählen.'
  if (code === 'EPERM' || code === 'EACCES') {
    return (
      'macOS lässt SSF den Ordner nicht lesen. In den Systemeinstellungen unter „Datenschutz & ' +
      'Sicherheit“ > „Fotos“ (oder „Festplattenvollzugriff“) SSF erlauben, dann SSF neu starten.'
    )
  }
  return `Der Ordner kann nicht gelesen werden${code ? ` (${code})` : ''}.`
}

export function isHeic(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return lower.endsWith('.heic') || lower.endsWith('.heif')
}

/** Newest first by capture time; file name as tie breaker so the order is stable. */
export function sortNewestFirst<T extends Pick<Picture, 'takenAt' | 'fileName'>>(
  pictures: readonly T[]
): T[] {
  return [...pictures].sort(
    (a, b) => b.takenAt.localeCompare(a.takenAt) || a.fileName.localeCompare(b.fileName)
  )
}

/**
 * Parses the output of macOS `sips -g creation <files>`: a line with the path, then
 * `  creation: 2026:11:21 14:03:22` (camera local time) or `  creation: <nil>`. Returns
 * path -> local date-time without zone ("2026-11-21T14:03:22"); files without a date are absent.
 */
export function parseCaptureDates(sipsOutput: string): Map<string, string> {
  const dates = new Map<string, string>()
  let path: string | undefined
  for (const line of sipsOutput.split('\n')) {
    const found = /^\s+creation: (\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})\s*$/.exec(line)
    if (found) {
      // cameras without a set clock write zeros
      if (path && found[1] !== '0000') {
        dates.set(path, `${found[1]}-${found[2]}-${found[3]}T${found[4]}`)
      }
    } else if (line.startsWith('/')) {
      path = line
    }
  }
  return dates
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
