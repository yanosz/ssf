import { describe, expect, it } from 'vitest'
import { FINN_HANDOVER_LINE, FINN_PRIVATE_SALE_LINE, FINN_SCOPE_LINE } from '../finn'
import { PRIVATE_SALE_LINE, SCOPE_LINE } from '../listingText'
import {
  FINN_GUIDANCE,
  FINN_REVIEW_SYSTEM_PROMPT,
  FinnTextReviewSchema,
  finnReviewUserPrompt
} from './finnReview'
import { normalizeReview } from './review'

const text = {
  title: 'Joma Elite XI triatlondrakt str. L',
  description: '  Drakt  for triatlon. ',
  bullets: ['Størrelse: L', '', ' Materiale: polyester ', 'Tilstand: lite brukt']
}

describe('finnReviewUserPrompt', () => {
  const prompt = finnReviewUserPrompt(text, {
    identification: 'Joma Elite XI triatlondrakt',
    conditionName: 'Pent brukt - I god stand',
    conditionText: 'Lite brukt'
  })
  it('carries the text from the fields in Norwegian, tidied and counted', () => {
    expect(prompt).toContain('Overskrift: Joma Elite XI triatlondrakt str. L')
    expect(prompt).toContain('Tilstand på FINN: Pent brukt - I god stand')
    expect(prompt).toContain('Selgerens tilstandstekst: "Lite brukt"')
    expect(prompt).toContain('Beskrivelse:\nDrakt for triatlon.')
    expect(prompt).toContain(
      'Punkter (3):\n- Størrelse: L\n- Materiale: polyester\n- Tilstand: lite brukt'
    )
  })
  it('says what is missing', () => {
    const empty = finnReviewUserPrompt(
      { title: '', description: ' ', bullets: [] },
      { identification: '', conditionName: null, conditionText: '' }
    )
    expect(empty).toContain('Vare: (ukjent)')
    expect(empty).toContain('Tilstand på FINN: (ikke valgt ennå)')
    expect(empty).toContain('Selgerens tilstandstekst: (ingen ennå)')
    expect(empty).toContain('Punkter (0):\n(ingen)')
  })
})

describe('the review prompt', () => {
  it("carries FINN's rules verbatim, the fixed lines and Jan's criteria in Norwegian", () => {
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain(FINN_GUIDANCE)
    expect(FINN_GUIDANCE).toContain('Unngå å bruke store bokstaver i overskriften')
    expect(FINN_GUIDANCE).toContain('Det er ikke tillatt å legge inn søkeord i annonsen')
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain(FINN_SCOPE_LINE)
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain(FINN_PRIVATE_SALE_LINE)
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain(
      'Et punkt som begynner med "Tilstand:", lar du stå uendret'
    )
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain('Ikke finn på noe.')
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain(
      'Beskrivelsen sier derfor ikke hvordan varen er samlet sett'
    )
    expect(FINN_REVIEW_SYSTEM_PROMPT).toContain('Svar på norsk (bokmål).')
    expect(FINN_REVIEW_SYSTEM_PROMPT).not.toContain('ebay.de')
  })
  it('has the shape of the German answer', () => {
    const ok = { description: 'x', bullets: ['a'], note: 'n', comments: [] }
    expect(FinnTextReviewSchema.safeParse(ok).success).toBe(true)
  })
})

describe('normalizeReview for finn.no', () => {
  const review = {
    description: ' Drakt for triatlon. ',
    bullets: [
      '- Størrelse: L',
      FINN_SCOPE_LINE,
      FINN_HANDOVER_LINE.pickup.replace(/\.$/, ''),
      FINN_HANDOVER_LINE.fiksFerdig.toUpperCase(),
      FINN_PRIVATE_SALE_LINE,
      'Selges som den er.',
      'Privat salg',
      'Tilstand: lite brukt'
    ],
    note: ' Slått sammen. ',
    comments: ['• Mål?', '']
  }
  it('drops the Norwegian lines the app adds itself, keeping "Tilstand:"', () => {
    expect(normalizeReview(review, 'nb')).toEqual({
      description: 'Drakt for triatlon.',
      bullets: ['Størrelse: L', 'Tilstand: lite brukt'],
      note: 'Slått sammen.',
      comments: ['Mål?']
    })
  })
  it('leaves the German lines to German offers', () => {
    const german = { ...review, bullets: [SCOPE_LINE, PRIVATE_SALE_LINE, 'Größe: L'] }
    expect(normalizeReview(german, 'nb').bullets).toEqual([
      SCOPE_LINE,
      PRIVATE_SALE_LINE,
      'Größe: L'
    ])
    expect(normalizeReview(german).bullets).toEqual(['Größe: L'])
    expect(normalizeReview(review).bullets).toContain(FINN_SCOPE_LINE)
  })
})
