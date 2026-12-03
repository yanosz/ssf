import { describe, expect, it } from 'vitest'
import { inView, isPlatform, platformOfView, statusInView, VIEWS } from './platform'

const ad = { adId: '123', publishedAt: '2026-12-01T10:00:00.000Z' }

describe('views of the offer list (Id 39)', () => {
  it('has one view per place to sell, finn.no without a platform yet', () => {
    expect(VIEWS.map((v) => v.label)).toEqual(['ebay.de', 'Kleinanzeigen', 'finn.no'])
    expect(VIEWS.map((v) => platformOfView(v.key))).toEqual(['ebay', 'kleinanzeigen', null])
    expect(isPlatform('finn')).toBe(false)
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
})
