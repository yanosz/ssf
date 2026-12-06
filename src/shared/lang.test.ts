import { describe, expect, it } from 'vitest'
import { langOf } from './lang'

describe('langOf', () => {
  it('speaks Norwegian for finn.no and German everywhere else (Id 40)', () => {
    expect(langOf('finn')).toBe('nb')
    expect(langOf('ebay')).toBe('de')
    expect(langOf('kleinanzeigen')).toBe('de')
    expect(langOf(undefined)).toBe('de')
  })
})
