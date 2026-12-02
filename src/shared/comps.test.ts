import { describe, expect, it } from 'vitest'
import { cheapestShippingEur, compLine, findComps, searchWords } from './comps'
import type { Comp } from './types'

const comps = (n: number): Comp[] =>
  Array.from({ length: n }, (_, i) => ({
    title: `Angebot ${i}`,
    priceEur: i + 1,
    url: `https://ebay.de/itm/${i}`,
    condition: null
  }))

/** A search that finds `hits[number of words]` listings, like eBay: fewer words, more hits. */
function fakeSearch(hits: Record<number, number>): {
  asked: string[]
  search: (query: string) => Promise<Comp[]>
} {
  const asked: string[] = []
  return {
    asked,
    search: async (query) => {
      asked.push(query)
      return comps(hits[query.split(' ').length] ?? 0)
    }
  }
}

describe('searchWords', () => {
  it('drops the characters that mean "or" in eBay\'s search', () => {
    expect(searchWords('I, Robot (2004)  DVD')).toEqual(['I', 'Robot', '2004', 'DVD'])
  })
})

describe('findComps', () => {
  const title = 'I Robot DVD Will Smith Original Kinofassung Science Fiction Action Film FSK 12'

  it('shortens a keyword title to the longest beginning that finds enough', async () => {
    // counts as measured on ebay.de on 2026-11-30
    const { search } = fakeSearch({ 2: 8, 3: 8, 4: 8, 5: 8, 6: 8, 7: 8, 8: 5, 9: 8, 10: 3 })
    const found = await findComps(title, search)
    expect(found.query).toBe('I Robot DVD Will Smith Original Kinofassung Science Fiction')
    expect(found.comps).toHaveLength(8)
  })
  it('asks for every beginning from two words up to the whole title, all at once', async () => {
    let open = 0
    let most = 0
    const asked: string[] = []
    await findComps(title, async (query) => {
      asked.push(query)
      open++
      most = Math.max(most, open)
      await new Promise((resolve) => setTimeout(resolve, 1))
      open--
      return []
    })
    expect(asked.map((q) => q.split(' ').length)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
    expect(most).toBe(12)
  })
  it('keeps the whole title when that already finds enough', async () => {
    const found = await findComps('Lego 6999 Cyber Saucer', fakeSearch({ 3: 4, 4: 6 }).search)
    expect(found.query).toBe('Lego 6999 Cyber Saucer')
  })
  it('never searches for a single word of a longer title', async () => {
    const { asked, search } = fakeSearch({})
    await findComps(title, search)
    expect(asked.every((q) => q.split(' ').length >= 2)).toBe(true)
  })
  it('takes what found the most when nothing finds enough, the longer one on a tie', async () => {
    const saw = 'Workzone Pendelhub-Stichsäge 800 W PT120701'
    const found = await findComps(saw, fakeSearch({ 2: 3, 3: 1 }).search)
    expect(found.query).toBe('Workzone Pendelhub-Stichsäge')
    expect(found.comps).toHaveLength(3)
    const tie = await findComps(saw, fakeSearch({ 2: 2, 3: 2, 4: 1 }).search)
    expect(tie.query).toBe('Workzone Pendelhub-Stichsäge 800')
    expect((await findComps(saw, fakeSearch({}).search)).query).toBe(saw)
  })
  it('takes the longest beginning that finds enough even when a shorter one finds fewer', async () => {
    const found = await findComps(title, fakeSearch({ 2: 3, 3: 9, 4: 2, 5: 6 }).search)
    expect(found.query).toBe('I Robot DVD Will Smith')
  })
  it('finds nothing for an empty title without searching', async () => {
    const { asked, search } = fakeSearch({ 1: 8 })
    expect(await findComps('  ', search)).toEqual({ query: '', comps: [] })
    expect(asked).toEqual([])
    expect((await findComps('Stronghold', search)).query).toBe('Stronghold')
  })
})

describe('cheapestShippingEur', () => {
  it('takes the cheapest cost eBay names, free shipping included', () => {
    expect(
      cheapestShippingEur([
        { shippingCost: { value: '5.95', currency: 'EUR' } },
        { shippingCost: { value: '1.80', currency: 'EUR' } }
      ])
    ).toBe(1.8)
    expect(cheapestShippingEur([{ shippingCost: { value: '0.00', currency: 'EUR' } }])).toBe(0)
  })

  it('is undefined when eBay names no cost in EUR', () => {
    expect(cheapestShippingEur(undefined)).toBeUndefined()
    expect(cheapestShippingEur([{}])).toBeUndefined()
    expect(
      cheapestShippingEur([{ shippingCost: { value: '4.00', currency: 'USD' } }])
    ).toBeUndefined()
  })
})

describe('compLine', () => {
  const comp: Comp = { title: 'I Robot DVD', priceEur: 3, url: 'u', condition: 'Gebraucht' }

  it('names item price, shipping and the total', () => {
    expect(compLine({ ...comp, shippingEur: 5.95 })).toBe(
      '- 3.00 EUR + 5.95 EUR Versand = 8.95 EUR | Gebraucht | I Robot DVD'
    )
    expect(compLine({ ...comp, shippingEur: 0 })).toBe(
      '- 3.00 EUR + 0.00 EUR Versand = 3.00 EUR | Gebraucht | I Robot DVD'
    )
  })

  it('says so when eBay names no shipping', () => {
    expect(compLine({ ...comp, condition: null })).toBe(
      '- 3.00 EUR, Versand unbekannt oder nur Abholung | ? | I Robot DVD'
    )
  })
})
