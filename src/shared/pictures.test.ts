import { describe, expect, it } from 'vitest'
import {
  isHeic,
  isImageFile,
  shouldScanDirectory,
  sortNewestFirst,
  toggleSelection,
  usageByPicture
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
  it('sorts by modifiedAt descending, then file name', () => {
    const sorted = sortNewestFirst([
      { modifiedAt: '2026-01-01T10:00:00.000Z', fileName: 'b.jpg' },
      { modifiedAt: '2026-01-02T10:00:00.000Z', fileName: 'z.jpg' },
      { modifiedAt: '2026-01-01T10:00:00.000Z', fileName: 'a.jpg' }
    ])
    expect(sorted.map((p) => p.fileName)).toEqual(['z.jpg', 'a.jpg', 'b.jpg'])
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
