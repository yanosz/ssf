import { describe, expect, it } from 'vitest'
import { FINN_TITLE_MAX } from '../finn'
import type { BarcodeCheck } from '../types'
import { DRAFT_SYSTEM_PROMPT, draftMessages, type DraftRound } from './draft'
import {
  FINN_DRAFT_SYSTEM_PROMPT,
  FINN_DRAFT_TURNS,
  FINN_REDRAFT_PROMPT,
  FinnDraftSchema,
  finnBarcodePrompt,
  finnFeedbackPrompt,
  itemDraftFromFinn,
  type FinnDraft
} from './finnDraft'

const answer: FinnDraft = {
  identification: ' Castore Red Bull Racing hettegenser, str. XL ',
  title: `Castore Oracle Red Bull Racing hettegenser str. XL marineblå ${'lang '.repeat(10)}`,
  bullets: [' Størrelse: XL ', '', 'Tilstand: ', 'Tilstand: pent brukt'],
  description: ' Hettegenser for Formel 1-fans. ',
  dimensionsCm: { length: 35, width: 25, height: 5 },
  weightKg: 0.5,
  confidence: 'high',
  questions: [' Har den lommer? ', '']
}

describe('FinnDraftSchema', () => {
  it('asks for no eBay category, search terms or item specifics', () => {
    expect(FinnDraftSchema.safeParse(answer).success).toBe(true)
    expect(Object.keys(FinnDraftSchema.shape)).not.toContain('categoryPath')
    expect(Object.keys(FinnDraftSchema.shape)).not.toContain('aspects')
  })
})

describe('itemDraftFromFinn', () => {
  const draft = itemDraftFromFinn(answer)
  it("keeps the title within FINN's 80 characters, cut at a word", () => {
    expect(draft.title.length).toBeLessThanOrEqual(FINN_TITLE_MAX)
    expect(draft.title).toMatch(
      /^Castore Oracle Red Bull Racing hettegenser str\. XL marineblå( lang)*$/
    )
  })
  it('tidies the text and drops empty points, also an empty "Tilstand:"', () => {
    expect(draft.identification).toBe('Castore Red Bull Racing hettegenser, str. XL')
    expect(draft.bullets).toEqual(['Størrelse: XL', 'Tilstand: pent brukt'])
    expect(draft.description).toBe('Hettegenser for Formel 1-fans.')
    expect(draft.questions).toEqual(['Har den lommer?'])
  })
  it('fills what FINN has no use for with empty values, keeping size and weight', () => {
    expect(draft.categoryPath).toBe('')
    expect(draft.categorySearchTerms).toEqual([])
    expect(draft.aspects).toEqual([])
    expect(draft.dimensionsCm).toEqual({ length: 35, width: 25, height: 5 })
    expect(draft.weightKg).toBe(0.5)
  })
})

describe('the prompt', () => {
  it("is Norwegian and carries FINN's rules, not eBay's title rule", () => {
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain('norsk (bokmål)')
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain('ikke en rekke søkeord')
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain(
      'Store bokstaver bare der vanlig rettskriving krever det'
    )
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain('ingen e-postadresse')
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain('andre markedsplasser')
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain(`Høyst ${FINN_TITLE_MAX} tegn`)
    expect(FINN_DRAFT_SYSTEM_PROMPT).not.toContain('Suchtreffer')
    // the Tilstand is a field of its own on FINN, chosen after the draft
    expect(FINN_DRAFT_SYSTEM_PROMPT).toContain(
      'Derfor sier verken overskriften eller beskrivelsen noe om hvordan varen er samlet sett'
    )
    expect(DRAFT_SYSTEM_PROMPT).not.toBe(FINN_DRAFT_SYSTEM_PROMPT)
  })
})

describe('finnBarcodePrompt', () => {
  const one: BarcodeCheck = {
    checkedFor: 'a',
    ean: '4006381333931',
    pictureId: 'a',
    matches: [{ title: 'Stabilo Textmarker', priceEur: 4.5, url: 'u', condition: 'Neu' }]
  }
  it('uses the eBay listings for identification only, without their prices', () => {
    const prompt = finnBarcodePrompt(one)
    expect(prompt).toContain('EAN 4006381333931')
    expect(prompt).toContain('- Stabilo Textmarker')
    expect(prompt).not.toContain('EUR')
    expect(prompt).toContain('Annonsen nevner verken eBay eller strekkoden.')
  })
  it('names every part of a bundle and says nothing without a barcode', () => {
    const bundle = { ...one, more: [{ ean: '4006381333948', pictureId: 'b', matches: [] }] }
    expect(finnBarcodePrompt(bundle)).toContain('2 ulike strekkoder')
    expect(finnBarcodePrompt(bundle)).toContain('- EAN 4006381333948: ingen annonse')
    expect(finnBarcodePrompt(null)).toBe('')
    expect(finnBarcodePrompt({ ...one, ean: null })).toBe('')
  })
})

describe('draftMessages for finn.no', () => {
  const round = (feedback: string | null): DraftRound => ({
    createdAt: '2026-12-06T10:00:00.000Z',
    feedback,
    pageUrl: null,
    draft: itemDraftFromFinn(answer)
  })
  it('asks in Norwegian and replays a round without the empty eBay fields', () => {
    const messages = draftMessages(
      ['img'],
      [round(null)],
      { feedback: 'Lite brukt' },
      null,
      FINN_DRAFT_TURNS
    )
    expect(messages).toHaveLength(3)
    const first = messages[0].content as { type: string; text?: string }[]
    expect(first.at(-1)?.text).toBe(
      'Her er 1 bilder av en vare (bilde 0 til 0). Finn ut hva det er, og lag utkastet til annonsen.'
    )
    const replayed = JSON.parse(messages[1].content as string)
    expect(Object.keys(replayed)).toEqual(Object.keys(FinnDraftSchema.shape))
    expect(messages[2].content).toBe(finnFeedbackPrompt('Lite brukt'))
  })
  it('asks anew in Norwegian without a correction', () => {
    const messages = draftMessages(
      ['img'],
      [round(null), round(null)],
      null,
      null,
      FINN_DRAFT_TURNS
    )
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user'])
    expect(messages[2].content).toBe(FINN_REDRAFT_PROMPT)
    expect(messages[4].content).toBe(FINN_REDRAFT_PROMPT)
  })
  it('asks with a product page in Norwegian and keeps the page out of the ad', () => {
    const page = { url: 'https://example.com/p', title: 'Produkt', text: 'Text' }
    const messages = draftMessages(['img'], [round(null)], { page }, null, FINN_DRAFT_TURNS)
    expect(messages.at(-1)?.content).toContain('Selgeren har funnet denne produktsiden')
    expect(messages.at(-1)?.content).toContain('nevner verken siden eller butikken')
    const taken = { ...round(null), pageUrl: page.url }
    const replay = draftMessages(['img'], [round(null), taken], null, null, FINN_DRAFT_TURNS)
    expect(replay[2].content).toBe('Produktside tatt med: https://example.com/p')
  })
})
