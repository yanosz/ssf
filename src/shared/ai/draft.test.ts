import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  ItemDraftSchema,
  TITLE_MAX,
  applyDraft,
  barcodePrompt,
  fitTitle,
  draftMessages,
  draftUserPrompt,
  feedbackPrompt,
  normalizeDraft,
  REDRAFT_PROMPT,
  textEditedSinceDraft,
  type DraftRound,
  type ItemDraft
} from './draft'

const draft: ItemDraft = {
  identification: ' Skylar Schwimmanzug XL ',
  title: 'x'.repeat(100),
  bullets: [' Marke: Skylar ', '', 'Größe: XL'],
  description: ' Schwarz-blau. ',
  categoryPath: 'Sport > Wassersport',
  categorySearchTerms: [' Schwimmanzug ', '', 'UV-Anzug Herren'],
  aspects: [
    { name: 'Marke', value: 'Skylar' },
    { name: 'Modell', value: ' ' }
  ],
  dimensionsCm: null,
  weightKg: 0.4,
  confidence: 'medium',
  questions: []
}

describe('ItemDraftSchema', () => {
  it('accepts the model output shape and rejects garbage', () => {
    expect(ItemDraftSchema.safeParse(draft).success).toBe(true)
    expect(ItemDraftSchema.safeParse({ ...draft, confidence: 'sure' }).success).toBe(false)
    expect(ItemDraftSchema.safeParse({ title: 'nur Titel' }).success).toBe(false)
  })
})

describe('normalizeDraft', () => {
  const normalized = normalizeDraft(draft)
  it('trims and caps the title at the eBay limit', () => {
    expect(normalized.title).toHaveLength(TITLE_MAX)
    expect(normalized.identification).toBe('Skylar Schwimmanzug XL')
  })
  it('trims the category search terms', () => {
    expect(normalized.categorySearchTerms).toEqual(['Schwimmanzug', 'UV-Anzug Herren'])
  })
  it('drops empty bullets and aspects', () => {
    expect(normalized.bullets).toEqual(['Marke: Skylar', 'Größe: XL'])
    expect(normalized.aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
})

describe('fitTitle', () => {
  it('keeps a title within the limit and tidies its spaces', () => {
    expect(fitTitle('  Workzone  Stichsäge 800 W ')).toBe('Workzone Stichsäge 800 W')
  })
  it('drops whole words from a title that is too long', () => {
    const long =
      'Casalux LED Lichtleiste 2er Set weiß RGBIC Musikmodus Fernbedienung Lightbar Gaming Deko'
    expect(fitTitle(long)).toBe(
      'Casalux LED Lichtleiste 2er Set weiß RGBIC Musikmodus Fernbedienung Lightbar'
    )
    // exactly 80 characters ending on a word stays whole
    const exact = `${'a'.repeat(39)} ${'b'.repeat(40)}`
    expect(fitTitle(`${exact} mehr`)).toBe(exact)
    expect(fitTitle('x'.repeat(100))).toHaveLength(TITLE_MAX)
  })
})

describe('applyDraft', () => {
  it('fills the offer fields and records the round, leaving the pictures alone', () => {
    const ebaySet = { basedOn: ['a', 'b', 'c'], pictures: [], leftOut: [], use: true }
    const offer = { pictureIds: ['a', 'b', 'c'], ebaySet, drafts: [] } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft) }
    const applied = applyDraft(offer, round)
    expect(applied.title).toHaveLength(TITLE_MAX)
    expect(applied.weightKg).toBe(0.4)
    expect(applied.drafts).toEqual([round])
    expect(applied.pictureIds).toEqual(['a', 'b', 'c'])
    expect(applied.ebaySet).toBe(ebaySet)
  })
})

describe('barcode', () => {
  const match = { title: 'CASALUX LED-Lichtleiste 2er', priceEur: 14.99, url: 'u', condition: null }
  const check = { checkedFor: 'a,b', ean: '4061459079890', pictureId: 'b', matches: [match] }
  const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft) }

  it('tells the AI the number and what eBay lists under it', () => {
    const text = draftUserPrompt(2, check)
    expect(text).toContain('EAN 4061459079890')
    expect(text).toContain('- CASALUX LED-Lichtleiste 2er (14.99 EUR)')
    expect(barcodePrompt({ ...check, matches: [] })).toContain('kein Angebot')
  })
  it('says nothing without a barcode', () => {
    expect(barcodePrompt(null)).toBe('')
    expect(barcodePrompt({ ...check, ean: null })).toBe('')
    expect(draftUserPrompt(2)).not.toContain('Strichcode')
  })
  it('puts the barcode number in as the one EAN item specific, whatever the AI wrote', () => {
    const offer = { pictureIds: ['a', 'b'], drafts: [], barcodeCheck: check } as unknown as Offer
    expect(applyDraft(offer, round).aspects).toEqual([
      { name: 'Marke', value: 'Skylar' },
      { name: 'EAN', value: '4061459079890' }
    ])
    const own = {
      ...round,
      draft: {
        ...round.draft,
        aspects: [
          { name: 'ean', value: '123' },
          { name: 'Marke', value: 'Skylar' },
          { name: 'EAN', value: '456' }
        ]
      }
    }
    expect(applyDraft(offer, own).aspects).toEqual([
      { name: 'EAN', value: '4061459079890' },
      { name: 'Marke', value: 'Skylar' }
    ])
    // without a barcode the AI's specifics stay as they are
    const none = { pictureIds: ['a'], drafts: [] } as unknown as Offer
    expect(applyDraft(none, round).aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
    expect(applyDraft(none, own).aspects).toEqual(own.draft.aspects)
  })
  it('treats several numbers as a bundle: each part named, no EAN for the listing', () => {
    const car = { title: 'Carrera GO Auto 64012', priceEur: 12, url: 'u', condition: null }
    const bundle = {
      ...check,
      more: [
        { ean: '4007486640122', pictureId: 'a', matches: [car] },
        { ean: '4007486612037', pictureId: 'c', matches: [] }
      ]
    }
    const text = barcodePrompt(bundle)
    expect(text).toContain('3 verschiedene Strichcodes')
    expect(text).toContain('- EAN 4061459079890: auf ebay.de z. B. "CASALUX LED-Lichtleiste 2er"')
    expect(text).toContain(
      '- EAN 4007486640122: auf ebay.de z. B. "Carrera GO Auto 64012" (12.00 EUR)'
    )
    expect(text).toContain('- EAN 4007486612037: auf ebay.de nennt gerade kein Angebot')
    expect(text).toContain('Trage keine EAN als Merkmal ein')
    const offer = {
      pictureIds: ['a', 'b', 'c'],
      drafts: [],
      barcodeCheck: bundle
    } as unknown as Offer
    expect(applyDraft(offer, round).aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
    const own = {
      ...round,
      draft: {
        ...round.draft,
        aspects: [...round.draft.aspects, { name: 'EAN', value: '4007486640122' }]
      }
    }
    expect(applyDraft(offer, own).aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
    // an empty list of further numbers is the single product again
    expect(barcodePrompt({ ...check, more: [] })).toContain('Auf einem der Fotos')
  })
})

describe('draftMessages', () => {
  const made = (title: string, asked: Partial<DraftRound> = {}): DraftRound => ({
    createdAt: '2026-12-02T10:00:00.000Z',
    feedback: null,
    pageUrl: null,
    draft: { ...draft, title },
    ...asked
  })
  /** Role and a short tag per turn: the pictures, a draft by its title, or the text asked. */
  const turns = (messages: ReturnType<typeof draftMessages>): string[] =>
    messages.map((m) =>
      typeof m.content !== 'string'
        ? `${m.role}: Fotos`
        : m.role === 'assistant'
          ? `assistant: ${JSON.parse(m.content).title}`
          : `user: ${m.content}`
    )

  it('starts with the pictures and the task for the first draft', () => {
    const messages = draftMessages(['a', 'b'], [], null, null)
    expect(turns(messages)).toEqual(['user: Fotos'])
    const content = messages[0].content as { type: string; text?: string }[]
    expect(content.map((c) => c.type)).toEqual(['image', 'image', 'text'])
    expect(content[2].text).toContain('2 Fotos')
  })
  it('replays each correction before the draft it produced and ends on the new request', () => {
    const rounds = [
      made('Entwurf 0'),
      made('Entwurf 1', { feedback: 'Kein Bosch, sondern Makita' }),
      made('Entwurf 2', { pageUrl: 'https://example.com/p' }),
      made('Entwurf 3')
    ]
    expect(turns(draftMessages(['a'], rounds, { feedback: 'Akku fehlt' }, null))).toEqual([
      'user: Fotos',
      'assistant: Entwurf 0',
      `user: ${feedbackPrompt('Kein Bosch, sondern Makita')}`,
      'assistant: Entwurf 1',
      'user: Produktseite übernommen: https://example.com/p',
      'assistant: Entwurf 2',
      `user: ${REDRAFT_PROMPT}`,
      'assistant: Entwurf 3',
      `user: ${feedbackPrompt('Akku fehlt')}`
    ])
  })
  it('asks anew without a correction, so the conversation never ends on a draft', () => {
    const messages = draftMessages(['a'], [made('Entwurf 0')], null, null)
    expect(turns(messages)).toEqual([
      'user: Fotos',
      'assistant: Entwurf 0',
      `user: ${REDRAFT_PROMPT}`
    ])
    expect(REDRAFT_PROMPT).toContain('Frühere Korrekturen')
  })
  it('sends the page text of a page taken over now', () => {
    const page = { url: 'https://example.com/p', title: 'Produkt', text: 'Maße 30 cm' }
    const last = draftMessages(['a'], [made('Entwurf 0')], { page }, null).at(-1)
    expect(last?.role).toBe('user')
    expect(last?.content).toContain('Maße 30 cm')
  })
})

describe('textEditedSinceDraft', () => {
  const last = normalizeDraft(draft)
  const offer = {
    title: last.title,
    description: last.description,
    bullets: last.bullets,
    drafts: [{ createdAt: '', feedback: null, pageUrl: null, draft: last }]
  }
  it('is false while the fields hold the last draft, blank lines and spaces aside', () => {
    expect(textEditedSinceDraft(offer)).toBe(false)
    expect(textEditedSinceDraft({ ...offer, bullets: [...last.bullets, ' ', ''] })).toBe(false)
    expect(textEditedSinceDraft({ ...offer, title: ` ${last.title} ` })).toBe(false)
    expect(textEditedSinceDraft({ ...offer, drafts: [] })).toBe(false)
  })
  it('is true when title, description or a bullet changed', () => {
    expect(textEditedSinceDraft({ ...offer, title: 'Mein Titel' })).toBe(true)
    expect(textEditedSinceDraft({ ...offer, description: 'Anders.' })).toBe(true)
    expect(textEditedSinceDraft({ ...offer, bullets: last.bullets.slice(1) })).toBe(true)
  })
})
