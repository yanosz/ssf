import { describe, expect, it } from 'vitest'
import {
  isHeic,
  isImageFile,
  findPhotosLibrary,
  parseCaptureDates,
  scanErrorText,
  shouldScanDirectory,
  sortNewestFirst,
  toggleSelection,
  usageByPicture,
  visiblePictures
} from './pictures'

describe('isImageFile', () => {
  it('accepts common image extensions case-insensitively', () => {
    for (const name of ['a.jpg', 'B.JPEG', 'c.png', 'IMG_0001.HEIC', 'd.heif']) {
      expect(isImageFile(name)).toBe(true)
    }
  })
  it('rejects other files and hidden files', () => {
    for (const name of ['notes.txt', 'movie.mov', 'noext', '.DS_Store', '._IMG_0001.jpg']) {
      expect(isImageFile(name)).toBe(false)
    }
  })
})

describe('shouldScanDirectory', () => {
  it('descends into normal and camera-roll subfolders', () => {
    for (const name of ['0', 'F', '2026', 'Camera Uploads', 'originals']) {
      expect(shouldScanDirectory(name)).toBe(true)
    }
  })
  it('skips hidden and derivative folders', () => {
    for (const name of ['.git', '.Trash', 'derivatives', 'Thumbnails', 'resources']) {
      expect(shouldScanDirectory(name)).toBe(false)
    }
  })
})

describe('isHeic', () => {
  it('detects heic and heif', () => {
    expect(isHeic('x.HEIC')).toBe(true)
    expect(isHeic('x.heif')).toBe(true)
    expect(isHeic('x.jpg')).toBe(false)
  })
})

describe('sortNewestFirst', () => {
  it('sorts by takenAt descending, then file name', () => {
    const sorted = sortNewestFirst([
      { takenAt: '2026-01-01T10:00:00.000Z', fileName: 'b.jpg' },
      { takenAt: '2026-01-02T10:00:00.000Z', fileName: 'z.jpg' },
      { takenAt: '2026-01-01T10:00:00.000Z', fileName: 'a.jpg' }
    ])
    expect(sorted.map((p) => p.fileName)).toEqual(['z.jpg', 'a.jpg', 'b.jpg'])
  })
})

describe('parseCaptureDates', () => {
  it('reads the capture date per file and leaves out files without one', () => {
    const output = [
      '/p/Photos Library.photoslibrary/originals/9/A.heic',
      '  creation: 2025:06:24 15:49:16',
      '/p/Photos Library.photoslibrary/originals/9/B.png',
      '  creation: <nil>',
      '/p/Photos Library.photoslibrary/originals/0/C.jpeg',
      '  creation: 2026:11:21 08:01:02',
      ''
    ].join('\n')
    expect([...parseCaptureDates(output)]).toEqual([
      ['/p/Photos Library.photoslibrary/originals/9/A.heic', '2025-06-24T15:49:16'],
      ['/p/Photos Library.photoslibrary/originals/0/C.jpeg', '2026-11-21T08:01:02']
    ])
  })
  it('ignores an unset camera clock and empty output', () => {
    expect(parseCaptureDates('/a/b.jpg\n  creation: 0000:00:00 00:00:00\n').size).toBe(0)
    expect(parseCaptureDates('').size).toBe(0)
  })
})

describe('usageByPicture', () => {
  it('maps each picture to the offers using it', () => {
    const usage = usageByPicture([
      { id: 'o1', pictureIds: ['p1', 'p2'] },
      { id: 'o2', pictureIds: ['p2'] }
    ])
    expect(usage.get('p1')).toEqual(['o1'])
    expect(usage.get('p2')).toEqual(['o1', 'o2'])
    expect(usage.has('p3')).toBe(false)
  })
})

describe('toggleSelection', () => {
  it('adds at the end and removes in place', () => {
    expect(toggleSelection(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleSelection(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})

describe('visiblePictures', () => {
  const pictures = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  it('keeps the newest pictures up to the limit', () => {
    expect(visiblePictures(pictures, [], 2).map((p) => p.id)).toEqual(['a', 'b'])
  })
  it('keeps selected pictures beyond the limit, in order', () => {
    expect(visiblePictures(pictures, ['d'], 2).map((p) => p.id)).toEqual(['a', 'b', 'd'])
  })
})

describe('findPhotosLibrary', () => {
  it('finds the library under its localised name', () => {
    expect(findPhotosLibrary(['Screenshots', 'Fotos-Mediathek.photoslibrary'])).toBe(
      'Fotos-Mediathek.photoslibrary'
    )
    expect(findPhotosLibrary(['Photos Library.photoslibrary'])).toBe('Photos Library.photoslibrary')
  })
  it('returns null without a library', () => {
    expect(findPhotosLibrary(['Screenshots', 'a.jpg'])).toBeNull()
  })
})

describe('scanErrorText', () => {
  it('explains missing folders and missing permission', () => {
    expect(scanErrorText('ENOENT')).toContain('gibt es nicht')
    expect(scanErrorText('EPERM')).toContain('Datenschutz')
    expect(scanErrorText('EIO')).toContain('EIO')
  })
})
