import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { findPhotosLibrary } from '@shared/pictures'

/**
 * The `originals` folder of the macOS Photos library, where iCloud Photos puts the iPhone
 * pictures (Id 21), or null if there is no library. The library always sits in ~/Pictures; it is
 * a package, so Finder's folder dialog does not let the user pick the folder inside by hand.
 */
export async function photosLibraryOriginals(): Promise<string | null> {
  const picturesDir = join(app.getPath('home'), 'Pictures')
  try {
    const library = findPhotosLibrary(await fs.readdir(picturesDir))
    return library ? join(picturesDir, library, 'originals') : null
  } catch {
    return null
  }
}
