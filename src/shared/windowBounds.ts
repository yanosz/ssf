export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

/** The fixed start size of the first versions; a saved window of exactly that size was never chosen. */
const OLD_DEFAULT = { width: 960, height: 800 }
const MAX_START_WIDTH = 1400

/**
 * Where the main window opens. The wizard pages are laid out not to scroll (Id 28), so without
 * a size I chose myself the window takes the full usable height of its display and up to 1400 px
 * of its width, centred. A saved window is restored as long as it is still on that display.
 */
export function startBounds(workArea: Bounds, saved: Bounds | null): Bounds {
  const chosen =
    saved !== null &&
    !(saved.width === OLD_DEFAULT.width && saved.height === OLD_DEFAULT.height) &&
    saved.x < workArea.x + workArea.width &&
    saved.x + saved.width > workArea.x &&
    saved.y < workArea.y + workArea.height &&
    saved.y + saved.height > workArea.y
  if (chosen) return saved
  const width = Math.min(MAX_START_WIDTH, workArea.width)
  return {
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y,
    width,
    height: workArea.height
  }
}
