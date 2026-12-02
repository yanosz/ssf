import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import { categoryQueries, defaultCondition, leafName, mergeCategories } from './categories'

describe('mergeCategories', () => {
  it('keeps order and drops duplicates by id', () => {
    const merged = mergeCategories(
      [
        { id: '1', path: 'A' },
        { id: '2', path: 'B' }
      ],
      [
        { id: '2', path: 'B' },
        { id: '3', path: 'C' }
      ]
    )
    expect(merged.map((c) => c.id)).toEqual(['1', '2', '3'])
  })
})

describe('defaultCondition', () => {
  it('prefers Gebraucht, falls back to the first option, null without options', () => {
    expect(
      defaultCondition([
        { id: '1000', name: 'Neu' },
        { id: '3000', name: 'Gebraucht' }
      ])
    ).toBe('3000')
    expect(defaultCondition([{ id: '1000', name: 'Neu' }])).toBe('1000')
    expect(defaultCondition([])).toBeNull()
  })
})

describe('leafName', () => {
  it('returns the last path segment', () => {
    expect(leafName('Sport > Wintersport > Eislaufen > Bekleidung')).toBe('Bekleidung')
    expect(leafName('')).toBe('')
  })
})

describe('categoryQueries', () => {
  it('asks for the text, the AI search terms and the path leaf, each once', () => {
    const offer = {
      categoryPath: 'Sport > Wintersport > Bekleidung',
      drafts: [{ draft: { categorySearchTerms: ['Eisschnelllauf Anzug', 'Bekleidung'] } }]
    } as unknown as Pick<Offer, 'drafts' | 'categoryPath'>
    expect(categoryQueries('Skylar Anzug', offer)).toEqual([
      'Skylar Anzug',
      'Eisschnelllauf Anzug',
      'Bekleidung'
    ])
    expect(categoryQueries('', { categoryPath: '', drafts: [] })).toEqual([])
  })
})
