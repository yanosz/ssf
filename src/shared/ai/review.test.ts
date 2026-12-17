import { describe, expect, it } from 'vitest'
import { PRIVATE_SALE_LINE, SCOPE_LINE } from '../listingText'
import {
  EBAY_GUIDANCE,
  REVIEW_SYSTEM_PROMPT,
  TextReviewSchema,
  applyReview,
  normalizeReview,
  reviewUserPrompt,
  type ReviewContext
} from './review'

const context: ReviewContext = {
  identification: 'Joma Elite XI Triathlonanzug, Größe L',
  conditionName: 'Gebraucht',
  conditionText: 'Selten getragen',
  aspects: [
    { name: 'Marke', value: 'Joma' },
    { name: 'Farbe', value: ' ' }
  ]
}

const text = {
  title: 'Joma Elite XI Triathlonanzug Gr. L',
  description: '  Schneller   Einteiler. ',
  bullets: ['Größe: L', '', '  Material: 85 % Polyester ', 'Zustand: gebraucht']
}

describe('reviewUserPrompt', () => {
  const prompt = reviewUserPrompt(text, context)

  it('carries the text from the fields, tidied and counted', () => {
    expect(prompt).toContain('Titel: Joma Elite XI Triathlonanzug Gr. L')
    expect(prompt).toContain('Beschreibung:\nSchneller Einteiler.')
    expect(prompt).toContain(
      'Stichpunkte (3):\n- Größe: L\n- Material: 85 % Polyester\n- Zustand: gebraucht'
    )
  })

  it('names the condition and the item specifics so the review can judge repetition', () => {
    expect(prompt).toContain('eBay-Zustand: Gebraucht')
    expect(prompt).toContain('Zustandstext des Verkäufers: "Selten getragen"')
    expect(prompt).toContain('Marke: Joma')
    expect(prompt).not.toContain('Farbe')
  })

  it('says what is still missing instead of leaving blanks', () => {
    const empty = reviewUserPrompt(
      { title: 'X', description: '', bullets: [] },
      { identification: '', conditionName: null, conditionText: '', aspects: [] }
    )
    expect(empty).toContain('eBay-Zustand: (noch nicht gewählt)')
    expect(empty).toContain('Zustandstext des Verkäufers: (noch keiner)')
    expect(empty).toContain('Beschreibung:\n(leer)')
    expect(empty).toContain('Stichpunkte (0):\n(keine)')
  })
})

describe('REVIEW_SYSTEM_PROMPT', () => {
  it('holds the criteria: no new facts, nothing a buyer must know dropped, condition once', () => {
    expect(REVIEW_SYSTEM_PROMPT).toContain('Erfinde nichts')
    expect(REVIEW_SYSTEM_PROMPT).toContain('Streiche nie, was ein Käufer wissen muss')
    expect(REVIEW_SYSTEM_PROMPT).toContain('"Zustand:"')
    expect(REVIEW_SYSTEM_PROMPT).toContain(SCOPE_LINE)
  })

  it("carries eBay's guidance below the criteria", () => {
    expect(REVIEW_SYSTEM_PROMPT).toContain(EBAY_GUIDANCE)
    expect(REVIEW_SYSTEM_PROMPT.indexOf(EBAY_GUIDANCE)).toBeGreaterThan(
      REVIEW_SYSTEM_PROMPT.indexOf('Erfinde nichts')
    )
  })

  it('keeps the listing text about the item: it addresses no one, only note and comments say du', () => {
    expect(REVIEW_SYSTEM_PROMPT).toContain(
      'Der Satz beschreibt den Artikel und spricht niemanden an'
    )
    expect(REVIEW_SYSTEM_PROMPT).toContain('Für die Stichpunkte gilt dasselbe.')
    expect(REVIEW_SYSTEM_PROMPT).toContain(
      'Nur in "note" und "comments" sprichst du den Verkäufer an'
    )
  })

  it('sends what cannot go into the text to the comments', () => {
    expect(REVIEW_SYSTEM_PROMPT).toContain('In "comments"')
    expect(REVIEW_SYSTEM_PROMPT).toContain('dafür müsste ich X wissen')
  })
})

describe('TextReviewSchema', () => {
  it('accepts the answer shape and rejects garbage', () => {
    expect(
      TextReviewSchema.safeParse({ description: 'a', bullets: ['b'], note: 'c', comments: [] })
        .success
    ).toBe(true)
    expect(TextReviewSchema.safeParse({ description: 'a', bullets: 'b' }).success).toBe(false)
  })
})

describe('normalizeReview', () => {
  it('trims, drops bullet marks, empty points and the lines the app adds itself', () => {
    expect(
      normalizeReview({
        description: ' Ein Satz. ',
        bullets: [
          '- Größe: L',
          '• Material: Polyester',
          '2) Reißverschluss vorne',
          '1x Trafo',
          '  ',
          'Lieferumfang wie abgebildet',
          'Das Paket wird je nach Verfügbarkeit mit DHL oder Hermes gesendet',
          'Versand an Packstation nur nach Absprache.',
          PRIVATE_SALE_LINE
        ],
        note: ' Gekürzt. ',
        comments: ['- Passt das Netzteil zu 230 V? ', ' ']
      })
    ).toEqual({
      description: 'Ein Satz.',
      bullets: ['Größe: L', 'Material: Polyester', 'Reißverschluss vorne', '1x Trafo'],
      note: 'Gekürzt.',
      comments: ['Passt das Netzteil zu 230 V?']
    })
  })
})

describe('applyReview', () => {
  it('replaces description and bullets and leaves everything else alone', () => {
    const offer = { ...text, conditionText: 'Selten getragen', aiCostUsd: 0.4 }
    const applied = applyReview(offer, {
      description: 'Neu.',
      bullets: ['A', 'B'],
      note: 'x',
      comments: ['Frage']
    })
    expect(applied).toEqual({ ...offer, description: 'Neu.', bullets: ['A', 'B'] })
    expect(offer.bullets).toHaveLength(4)
  })
})
