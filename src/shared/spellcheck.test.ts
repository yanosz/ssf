import { describe, expect, it } from 'vitest'
import { applyReplacement, parseLanguageToolResponse } from './spellcheck'

describe('parseLanguageToolResponse', () => {
  it('maps matches with the flagged text and capped replacements', () => {
    const text = 'Das ist ein Tset.'
    const matches = parseLanguageToolResponse(
      {
        matches: [
          {
            offset: 12,
            length: 4,
            message: 'Möglicher Tippfehler gefunden.',
            shortMessage: 'Rechtschreibfehler',
            replacements: ['Test', 'Tost', 'Tat', 'Tee', 'Tut', 'Ton'].map((v) => ({ value: v }))
          }
        ]
      },
      text
    )
    expect(matches).toEqual([
      {
        offset: 12,
        length: 4,
        message: 'Rechtschreibfehler',
        text: 'Tset',
        replacements: ['Test', 'Tost', 'Tat', 'Tee', 'Tut']
      }
    ])
    expect(parseLanguageToolResponse({}, text)).toEqual([])
  })
})

describe('applyReplacement', () => {
  it('replaces exactly the flagged span', () => {
    const match = { offset: 12, length: 4, message: '', text: 'Tset', replacements: ['Test'] }
    expect(applyReplacement('Das ist ein Tset.', match, 'Test')).toBe('Das ist ein Test.')
  })
})
