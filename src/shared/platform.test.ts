import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SORT,
  inView,
  isPlatform,
  nextSort,
  offersInView,
  platformOfView,
  sortOffers,
  statusInView,
  statusOptions,
  VIEWS
} from './platform'
import type { Offer } from './types'

const ad = { adId: '123', publishedAt: '2026-12-01T10:00:00.000Z' }

describe('views of the offer list (Id 39)', () => {
  it('has one view per place to sell, each making offers for its place', () => {
    expect(VIEWS.map((v) => v.label)).toEqual(['ebay.de', 'Kleinanzeigen', 'finn.no'])
    expect(VIEWS.map((v) => platformOfView(v.key))).toEqual(['ebay', 'kleinanzeigen', 'finn'])
    expect(isPlatform('finn')).toBe(true)
    expect(isPlatform('amazon')).toBe(false)
    expect(isPlatform(undefined)).toBe(false)
  })

  it('shows an offer in the view of its platform', () => {
    expect(inView({ platform: 'ebay' }, 'ebay')).toBe(true)
    expect(inView({ platform: 'ebay' }, 'kleinanzeigen')).toBe(false)
    expect(inView({ platform: 'kleinanzeigen' }, 'kleinanzeigen')).toBe(true)
    expect(inView({ platform: 'kleinanzeigen', kleinanzeigen: ad }, 'ebay')).toBe(false)
    expect(inView({ platform: 'ebay' }, 'finn')).toBe(false)
  })

  it('shows an eBay offer with an ad on Kleinanzeigen in both views', () => {
    const both = { platform: 'ebay', kleinanzeigen: ad } as const
    expect(inView(both, 'ebay')).toBe(true)
    expect(inView(both, 'kleinanzeigen')).toBe(true)
  })

  it('names the state in the place the view is about', () => {
    const both = { status: 'scheduled', kleinanzeigen: ad } as const
    expect(statusInView(both, 'ebay')).toBe('Geplant')
    expect(statusInView(both, 'kleinanzeigen')).toBe('Eingestellt')
    expect(statusInView({ status: 'draft', kleinanzeigen: null }, 'kleinanzeigen')).toBe('Entwurf')
    expect(statusInView({ status: 'deleted' }, 'ebay')).toBe('Bei eBay gelöscht')
  })

  it('shows a finn.no offer in its own view only (Id 40)', () => {
    expect(inView({ platform: 'finn' }, 'finn')).toBe(true)
    expect(inView({ platform: 'finn' }, 'ebay')).toBe(false)
    expect(inView({ platform: 'finn' }, 'kleinanzeigen')).toBe(false)
  })

  it('names the state on FINN in Norwegian', () => {
    const kode = { finnkode: '482271691', openedAt: '2026-12-06T10:00:00.000Z' }
    expect(statusInView({ status: 'draft' }, 'finn')).toBe('Utkast')
    expect(statusInView({ status: 'draft', finn: null }, 'finn')).toBe('Utkast')
    expect(statusInView({ status: 'draft', finn: { ...kode, publishedAt: null } }, 'finn')).toBe(
      'Utkast på FINN'
    )
    expect(
      statusInView(
        { status: 'draft', finn: { ...kode, publishedAt: '2026-12-06T11:00:00.000Z' } },
        'finn'
      )
    ).toBe('Lagt ut')
  })
})

type Row = Pick<Offer, 'title' | 'status' | 'updatedAt' | 'platform' | 'kleinanzeigen' | 'finn'>

function row(title: string, status: Offer['status'], day: number, more: Partial<Row> = {}): Row {
  const updatedAt = `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`
  return { title, status, updatedAt, platform: 'ebay', ...more }
}

const titles = (rows: Row[]): string[] => rows.map((r) => r.title)

describe('sorting the offer list (Id 39)', () => {
  const rows = [
    row('lampe 10', 'live', 3),
    row('Zelt', 'sold', 5),
    row('', 'draft', 6),
    row('Lampe 2', 'draft', 1),
    row('Äpfelkiste', 'live', 4),
    row('lampe 2', 'ended', 2)
  ]

  it('starts with the last change, newest first', () => {
    expect(DEFAULT_SORT).toEqual({ column: 'changed', descending: true })
    expect(
      sortOffers(rows, 'ebay', DEFAULT_SORT, 'de-DE').map((r) => r.updatedAt.slice(8, 10))
    ).toEqual(['06', '05', '04', '03', '02', '01'])
    expect(
      sortOffers(rows, 'ebay', { column: 'changed', descending: false }, 'de-DE')[0].title
    ).toBe('Lampe 2')
  })

  it('sorts titles in the language of the view, case ignored, numbers as numbers', () => {
    const az = sortOffers(rows, 'ebay', { column: 'title', descending: false }, 'de-DE')
    // equal titles: the newer change first; no title: last
    expect(titles(az)).toEqual(['Äpfelkiste', 'lampe 2', 'Lampe 2', 'lampe 10', 'Zelt', ''])
    const za = sortOffers(rows, 'ebay', { column: 'title', descending: true }, 'de-DE')
    expect(titles(za)).toEqual(['Zelt', 'lampe 10', 'lampe 2', 'Lampe 2', 'Äpfelkiste', ''])
  })

  it('sorts Norwegian titles the Norwegian way: æ, ø, å after z', () => {
    const finn = [row('Åre', 'draft', 1), row('Zebra', 'draft', 2), row('Ørn', 'draft', 3)]
    const az = sortOffers(finn, 'finn', { column: 'title', descending: false }, 'nb-NO')
    expect(titles(az)).toEqual(['Zebra', 'Ørn', 'Åre'])
  })

  it('sorts states in the order an offer goes through them, ties newest first', () => {
    const byStatus = sortOffers(rows, 'ebay', { column: 'status', descending: false }, 'de-DE')
    expect(byStatus.map((r) => statusInView(r, 'ebay'))).toEqual([
      'Entwurf',
      'Entwurf',
      'Online',
      'Online',
      'Verkauft',
      'Beendet'
    ])
    expect(titles(byStatus).slice(0, 4)).toEqual(['', 'Lampe 2', 'Äpfelkiste', 'lampe 10'])
    const reversed = sortOffers(rows, 'ebay', { column: 'status', descending: true }, 'de-DE')
    expect(statusInView(reversed[0], 'ebay')).toBe('Beendet')
    expect(titles(reversed).slice(2, 4)).toEqual(['Äpfelkiste', 'lampe 10'])
  })

  it('a click on a new column sorts by it, a second one turns the order round', () => {
    expect(nextSort(DEFAULT_SORT, 'title')).toEqual({ column: 'title', descending: false })
    expect(nextSort({ column: 'title', descending: false }, 'title')).toEqual({
      column: 'title',
      descending: true
    })
    expect(nextSort({ column: 'title', descending: true }, 'status')).toEqual({
      column: 'status',
      descending: false
    })
    expect(nextSort({ column: 'title', descending: false }, 'changed')).toEqual(DEFAULT_SORT)
    expect(nextSort(DEFAULT_SORT, 'changed')).toEqual({ column: 'changed', descending: false })
  })

  it('does not change the list it is given', () => {
    const copy = [...rows]
    sortOffers(rows, 'ebay', { column: 'title', descending: false }, 'de-DE')
    expect(rows).toEqual(copy)
  })
})

describe('filtering the offer list by status (Id 39)', () => {
  const ad = { adId: '1', publishedAt: '2026-12-01T10:00:00.000Z' }
  const rows = [
    row('A', 'live', 1),
    row('B', 'sold', 2),
    row('C', 'live', 3, { kleinanzeigen: ad }),
    row('D', 'draft', 4, { platform: 'kleinanzeigen' }),
    row('E', 'draft', 5, { platform: 'finn' })
  ]

  it('offers the states that occur in the view, with their counts, in their order', () => {
    expect(statusOptions(rows.slice(0, 3), 'ebay')).toEqual([
      { status: 'Online', count: 2 },
      { status: 'Verkauft', count: 1 }
    ])
    expect(statusOptions([rows[2], rows[3]], 'kleinanzeigen')).toEqual([
      { status: 'Entwurf', count: 1 },
      { status: 'Eingestellt', count: 1 }
    ])
    expect(statusOptions([rows[4]], 'finn')).toEqual([{ status: 'Utkast', count: 1 }])
    expect(statusOptions([], 'ebay')).toEqual([])
  })

  it('shows all offers of the view without a chosen status, sorted', () => {
    const all = offersInView(rows, 'ebay', null, DEFAULT_SORT, 'de-DE')
    expect(titles(all.offers)).toEqual(['C', 'B', 'A'])
    expect(all.total).toBe(3)
    expect(all.status).toBeNull()
    expect(all.statuses).toEqual([
      { status: 'Online', count: 2 },
      { status: 'Verkauft', count: 1 }
    ])
  })

  it('shows the offers with the chosen status, counted in the view', () => {
    const live = offersInView(rows, 'ebay', 'Online', DEFAULT_SORT, 'de-DE')
    expect(titles(live.offers)).toEqual(['C', 'A'])
    expect(live.total).toBe(3)
    expect(live.status).toBe('Online')
    const placed = offersInView(rows, 'kleinanzeigen', 'Eingestellt', DEFAULT_SORT, 'de-DE')
    expect(titles(placed.offers)).toEqual(['C'])
  })

  it('shows all again when no offer has the chosen status any more', () => {
    const gone = offersInView(rows, 'ebay', 'Beendet', DEFAULT_SORT, 'de-DE')
    expect(titles(gone.offers)).toEqual(['C', 'B', 'A'])
    expect(gone.status).toBeNull()
    // a status of another view counts as none
    expect(offersInView(rows, 'finn', 'Online', DEFAULT_SORT, 'nb-NO').status).toBeNull()
  })
})
