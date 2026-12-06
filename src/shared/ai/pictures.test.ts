import { describe, expect, it } from 'vitest'
import {
  PictureSetSchema,
  buildEbaySet,
  normalizeProposal,
  picturesUserPrompt,
  removeFromSet,
  takeBackIn,
  withoutDuplicates,
  type PictureProposal
} from './pictures'

const box = { x: 0.2, y: 0.1, width: 0.5, height: 0.8 }
const zoom = { x: 0.3, y: 0.3, width: 0.2, height: 0.2 }
const entry = (
  index: number,
  duplicateOf: number | null = null,
  crop: typeof box | null = box
): PictureProposal['pictures'][number] => ({
  index,
  crop,
  rotate: '0',
  light: 'ok',
  colorCast: 'none',
  duplicateOf,
  part: ''
})

const raw: PictureProposal = {
  order: [2, 2, 7, -1],
  pictures: [
    { ...entry(0), rotate: '180', light: 'too_dark', colorCast: 'warm' },
    entry(1, 0, { x: 0.9, y: 0, width: 0.5, height: 0.5 }),
    entry(7)
  ],
  hero: { index: 0, crop: { x: 0.3, y: 0.2, width: 0.3, height: 0.3 } },
  details: [
    { index: 0, crop: zoom, label: ' Typenschild ' },
    { index: 9, crop: zoom, label: 'gibt es nicht' },
    { index: 2, crop: { x: 0.3, y: 0.3, width: 0.01, height: 0.2 }, label: 'zu klein' },
    { index: 1, crop: zoom, label: 'Etikett' },
    { index: 2, crop: zoom, label: 'drittes' }
  ]
}

describe('PictureSetSchema', () => {
  it('accepts the model output shape and rejects garbage', () => {
    expect(PictureSetSchema.safeParse(raw).success).toBe(true)
    expect(PictureSetSchema.safeParse({ order: 'x' }).success).toBe(false)
  })
})

describe('normalizeProposal', () => {
  const proposal = normalizeProposal(raw, 3)
  it('repairs the order: unique, in range, complete', () => {
    expect(proposal.order).toEqual([2, 0, 1])
  })
  it('keeps one entry per sent picture, dropping broken boxes', () => {
    expect(proposal.pictures.map((p) => p.index)).toEqual([2, 0, 1])
    expect(proposal.pictures[0]).toEqual(entry(2, null, null))
    expect(proposal.pictures[1].crop).toEqual(box)
    expect(proposal.pictures[2]).toEqual(entry(1, 0, null))
  })
  it('keeps the title picture and at most two usable close-ups', () => {
    expect(proposal.hero?.index).toBe(0)
    expect(proposal.details.map((d) => [d.index, d.label])).toEqual([
      [0, 'Typenschild'],
      [1, 'Etikett']
    ])
    expect(normalizeProposal({ ...raw, hero: { index: 5, crop: zoom } }, 3).hero).toBeNull()
  })
})

describe('withoutDuplicates', () => {
  it('keeps exactly one of two pictures that name each other', () => {
    expect(withoutDuplicates([entry(0, 1), entry(1, 0), entry(2)])).toEqual([1, 2])
  })
  it('keeps the better picture and the proposed order', () => {
    expect(withoutDuplicates([entry(2), entry(0, 2), entry(1)])).toEqual([2, 1])
  })
})

describe('buildEbaySet', () => {
  const set = buildEbaySet(['a', 'b', 'c'], normalizeProposal(raw, 3))
  it('puts the composed title picture first, then the kept pictures, then close-ups', () => {
    expect(set.pictures.map((p) => [p.pictureId, p.detail])).toEqual([
      ['a', 'Titelbild'],
      ['c', null],
      ['a', null],
      ['a', 'Typenschild']
    ])
    expect(set.use).toBe(true)
    expect(set.basedOn).toEqual(['a', 'b', 'c'])
  })
  it('carries turn and tone of a picture over to what is cut out of it', () => {
    const tone = { light: 'too_dark', colorCast: 'warm' }
    expect(set.pictures[2]).toEqual({
      pictureId: 'a',
      optimized: true,
      crop: box,
      rotate: 180,
      tone,
      detail: null
    })
    expect(set.pictures[0]).toMatchObject({ rotate: 180, tone, optimized: true })
  })
  it('leaves out duplicates with the reason, and what was cut out of them', () => {
    expect(set.leftOut).toHaveLength(1)
    expect(set.leftOut[0].picture.pictureId).toBe('b')
    expect(set.leftOut[0].reason).toBe('Zeigt fast dasselbe wie Bild 3')
    expect(set.pictures.some((p) => p.detail === 'Etikett')).toBe(false)
  })
  it('drops a cut-out that shows what its picture shows anyway', () => {
    const almost = { x: 0.22, y: 0.1, width: 0.5, height: 0.8 }
    const same = buildEbaySet(
      ['a'],
      normalizeProposal(
        { order: [0], pictures: [entry(0)], hero: { index: 0, crop: almost }, details: [] },
        1
      )
    )
    expect(same.pictures.map((p) => p.detail)).toEqual([null])
  })
})

describe('a bundle', () => {
  // 30 pictures: an overview, then 14 parts with packaging and content each, then one more
  const parts = (count: number): PictureProposal => ({
    order: Array.from({ length: count }, (_, i) => i),
    pictures: Array.from({ length: count }, (_, i) => ({
      ...entry(i),
      part: i === 0 ? '' : ` Teil ${Math.ceil(i / 2)} `
    })),
    hero: null,
    details: []
  })
  const ids = (count: number): string[] => Array.from({ length: count }, (_, i) => `p${i}`)

  it('keeps every picture apart while the set fits into what eBay takes', () => {
    const set = buildEbaySet(ids(24), normalizeProposal(parts(24), 24))
    expect(set.pictures).toHaveLength(24)
    expect(set.pictures.every((p) => !p.beside)).toBe(true)
    expect(set.pictures[1].part).toBe('Teil 1')
    expect(set.pictures[0].part).toBeUndefined()
  })
  it('joins pictures of the same part, last parts first, only as far as needed', () => {
    const set = buildEbaySet(ids(30), normalizeProposal(parts(30), 30))
    expect(set.pictures).toHaveLength(24)
    // six pairs from the end are joined, the first parts stay two pictures each
    expect(set.pictures.filter((p) => p.beside)).toHaveLength(6)
    expect(set.pictures[1].beside).toBeUndefined()
    expect(set.pictures[2].beside).toBeUndefined()
    const last = set.pictures[23]
    expect([last.pictureId, last.part, last.beside?.map((b) => b.pictureId)]).toEqual([
      'p29',
      'Teil 15',
      undefined
    ])
    const joined = set.pictures[22]
    expect([joined.pictureId, joined.beside?.map((b) => b.pictureId)]).toEqual(['p27', ['p28']])
    // nothing is lost
    const shown = set.pictures.flatMap((p) => [
      p.pictureId,
      ...(p.beside ?? []).map((b) => b.pictureId)
    ])
    expect([...shown].sort()).toEqual(ids(30).sort())
  })
  it('gives a picture the model said nothing about no part', () => {
    const set = buildEbaySet(ids(3), normalizeProposal({ ...parts(3), pictures: [] }, 3))
    expect(set.pictures.every((p) => p.part === undefined)).toBe(true)
  })
})

describe('editing the set', () => {
  const set = buildEbaySet(['a', 'b', 'c'], normalizeProposal(raw, 3))
  it('removes a picture', () => {
    expect(removeFromSet(set, 0).pictures.map((p) => p.detail)).toEqual([null, null, 'Typenschild'])
  })
  it('takes a left-out picture back in at the end', () => {
    const next = takeBackIn(set, 0)
    expect(next.leftOut).toEqual([])
    expect(next.pictures[next.pictures.length - 1].pictureId).toBe('b')
    expect(takeBackIn(set, 5)).toBe(set)
  })
})

describe('a finn.no offer (Id 40)', () => {
  it('asks for the labels in Norwegian and does not speak of eBay', () => {
    const prompt = picturesUserPrompt(3, 'Joma triatlondrakt str. L', 'nb')
    expect(prompt).toContain('Der Artikel: Joma triatlondrakt str. L.')
    expect(prompt).toContain('Norwegisch (Bokmål)')
    expect(prompt).not.toContain('eBay')
    expect(picturesUserPrompt(3, 'Stichsäge')).toBe(
      'Hier sind 3 Fotos für ein Angebot (Bild 0 bis 2). Der Artikel: Stichsäge. Stelle den Bildersatz für eBay zusammen.'
    )
  })
  it('names the composed title picture and the reasons in Norwegian', () => {
    const set = buildEbaySet(['a', 'b', 'c'], normalizeProposal(raw, 3), 'nb')
    expect(set.pictures[0].detail).toBe('Forsidebilde')
    expect(set.leftOut[0].reason).toBe('Viser nesten det samme som bilde 3')
  })
})
