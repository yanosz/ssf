import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  ItemDraftSchema,
  TITLE_MAX,
  applyDraft,
  normalizeDraft,
  toggleOptimize,
  withoutDuplicates,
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
  pictureOrder: [2, 2, 7, -1],
  pictures: [
    {
      index: 0,
      crop: { x: 0.2, y: 0.1, width: 0.5, height: 0.8 },
      rotate: '180',
      light: 'too_dark',
      colorCast: 'warm',
      duplicateOf: null
    },
    {
      index: 1,
      crop: { x: 0.9, y: 0, width: 0.5, height: 0.5 },
      rotate: '0',
      light: 'ok',
      colorCast: 'none',
      duplicateOf: 0
    },
    { index: 7, crop: null, rotate: '0', light: 'ok', colorCast: 'none', duplicateOf: null }
  ],
  hero: { index: 0, crop: { x: 0.3, y: 0.2, width: 0.3, height: 0.3 } },
  details: [
    { index: 0, crop: { x: 0.3, y: 0.3, width: 0.2, height: 0.2 }, label: ' Typenschild ' },
    { index: 1, crop: { x: 0.3, y: 0.3, width: 0.2, height: 0.2 }, label: 'Etikett' },
    { index: 9, crop: { x: 0.3, y: 0.3, width: 0.2, height: 0.2 }, label: 'gibt es nicht' },
    { index: 2, crop: { x: 0.3, y: 0.3, width: 0.01, height: 0.2 }, label: 'zu klein' },
    { index: 2, crop: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }, label: 'drittes' }
  ],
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
  const normalized = normalizeDraft(draft, 3)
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
  it('repairs the picture order: unique, in range, complete', () => {
    expect(normalized.pictureOrder).toEqual([2, 0, 1])
  })
  it('keeps one picture entry per sent picture, dropping broken crops', () => {
    expect(normalized.pictures.map((p) => p.index)).toEqual([2, 0, 1])
    expect(normalized.pictures[1].crop).toEqual({ x: 0.2, y: 0.1, width: 0.5, height: 0.8 })
    const untouched = { crop: null, rotate: '0', light: 'ok', colorCast: 'none' }
    expect(normalized.pictures[2]).toEqual({ index: 1, ...untouched, duplicateOf: 0 })
    expect(normalized.pictures[0]).toEqual({ index: 2, ...untouched, duplicateOf: null })
  })
  it('keeps at most two usable close-ups', () => {
    expect(normalized.details.map((d) => [d.index, d.label])).toEqual([
      [0, 'Typenschild'],
      [1, 'Etikett']
    ])
  })
  it('copes with rounds stored before rotation and close-ups existed', () => {
    const old = {
      ...draft,
      details: undefined,
      pictures: [{ index: 0, crop: null, duplicateOf: null }]
    }
    const repaired = normalizeDraft(old as unknown as ItemDraft, 1)
    expect(repaired.details).toEqual([])
    expect(normalizeDraft({ ...draft, hero: undefined } as unknown as ItemDraft, 3).hero).toBeNull()
    expect(repaired.pictures[0].rotate).toBe('0')
  })
})

describe('applyDraft', () => {
  it('fills the offer fields, reorders pictures and records the round', () => {
    const offer = { pictureIds: ['a', 'b', 'c'], drafts: [] } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft, 3) }
    const applied = applyDraft(offer, round)
    // b shows the same as a and is deselected
    expect(applied.pictureIds).toEqual(['c', 'a'])
    expect(applied.title).toHaveLength(TITLE_MAX)
    expect(applied.weightKg).toBe(0.4)
    expect(applied.drafts).toEqual([round])
    expect(applied.pictureVariants['b']).toEqual({
      enabled: true,
      crop: null,
      duplicateOf: 'a',
      rotate: 0,
      tone: { light: 'ok', colorCast: 'none' }
    })
    expect(applied.pictureVariants['a'].tone).toEqual({ light: 'too_dark', colorCast: 'warm' })
    expect(applied.pictureVariants['a'].crop).not.toBeNull()
    expect(applied.pictureVariants['a'].rotate).toBe(180)
    // the composed title picture comes along; the close-up from the deselected duplicate goes
    expect(applied.pictureDetails).toEqual([
      {
        pictureId: 'a',
        crop: { x: 0.3, y: 0.2, width: 0.3, height: 0.3 },
        label: 'Titelbild',
        hero: true
      },
      { pictureId: 'a', crop: { x: 0.3, y: 0.3, width: 0.2, height: 0.2 }, label: 'Typenschild' }
    ])
  })
  it('optimises by default but keeps a picture I switched off', () => {
    const offer = {
      pictureIds: ['a', 'b', 'c'],
      drafts: [],
      pictureVariants: {
        a: { enabled: false, crop: null, duplicateOf: null, rotate: 0 },
        // written before optimising became the default: "off" was never my choice
        b: { enabled: false, crop: null, duplicateOf: null }
      }
    } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft, 3) }
    const applied = applyDraft(offer, round)
    expect(applied.pictureVariants['a'].enabled).toBe(false)
    expect(applied.pictureVariants['b'].enabled).toBe(true)
    expect(applied.pictureVariants['c'].enabled).toBe(true)
  })
  it('keeps my Optimieren choice across rounds', () => {
    const offer = {
      pictureIds: ['a', 'b', 'c'],
      drafts: [],
      pictureVariants: { a: { enabled: true, crop: null, duplicateOf: null } }
    } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft, 3) }
    expect(applyDraft(offer, round).pictureVariants['a'].enabled).toBe(true)
  })
})

describe('withoutDuplicates', () => {
  const entry = (index: number, duplicateOf: number | null): ItemDraft['pictures'][number] => ({
    index,
    crop: null,
    rotate: '0',
    light: 'ok',
    colorCast: 'none',
    duplicateOf
  })
  it('keeps exactly one of two pictures that name each other', () => {
    expect(withoutDuplicates([entry(0, 1), entry(1, 0), entry(2, null)])).toEqual([1, 2])
  })
  it('keeps the better picture and the proposed order', () => {
    expect(withoutDuplicates([entry(2, null), entry(0, 2), entry(1, null)])).toEqual([2, 1])
  })
})

describe('toggleOptimize', () => {
  it('switches enabled and keeps the hints', () => {
    const offer = {
      pictureVariants: { a: { enabled: false, crop: null, duplicateOf: 'b' } }
    } as unknown as Offer
    const on = toggleOptimize(offer, 'a')
    expect(on.pictureVariants['a']).toEqual({ enabled: true, crop: null, duplicateOf: 'b' })
    expect(toggleOptimize(on, 'a').pictureVariants['a'].enabled).toBe(false)
    expect(toggleOptimize(offer, 'new').pictureVariants['new']).toEqual({
      enabled: true,
      crop: null,
      duplicateOf: null
    })
  })
})
