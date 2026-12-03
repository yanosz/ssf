import { describe, expect, it } from 'vitest'
import {
  KA_CONDITIONS,
  KA_DEFAULT_CONDITION,
  KA_TITLE_MAX,
  kleinanzeigenAd,
  kleinanzeigenCondition,
  kleinanzeigenPrice,
  kleinanzeigenProblems,
  publishedAdId
} from './kleinanzeigen'
import type { PriceProposal } from './types'

const proposal = { marketValueEur: 24.6, startPriceEur: 5, buyNowPriceEur: 30 } as PriceProposal
const offer = {
  title: 'DFB Willy Becher 3er Set 0,2l Gläser Deutschland Fanartikel 2006 OVP Trinkglas',
  bullets: ['Inhalt: 3 Willy-Becher', ' ', 'Material: Glas'],
  description: 'Gläser in Schwarz-Rot-Gold.\n\nDer Originalkarton ist vorhanden.',
  conditionText: 'Kaum genutzt',
  conditionId: '3000',
  priceProposal: proposal,
  buyNowPriceEur: null
}

describe('kleinanzeigenAd', () => {
  it('shortens the title to 65 characters at a word', () => {
    const { title } = kleinanzeigenAd(offer)
    expect(title).toBe('DFB Willy Becher 3er Set 0,2l Gläser Deutschland Fanartikel 2006')
    expect(title.length).toBeLessThanOrEqual(KA_TITLE_MAX)
    expect(kleinanzeigenAd({ ...offer, title: 'Kreissäge' }).title).toBe('Kreissäge')
  })
  it('names the condition once when a bullet point already does (Id 6)', () => {
    const { description } = kleinanzeigenAd({
      ...offer,
      bullets: ['Material: Glas', 'Zustand: gebraucht'],
      conditionText: 'Kaum genutzt'
    })
    expect(description.match(/Zustand/g)).toHaveLength(1)
    expect(description).toContain('• Material: Glas\n• Zustand: Kaum genutzt\n\nLieferumfang')
  })
  it('writes the description as plain text and always says pickup only', () => {
    expect(kleinanzeigenAd(offer).description).toBe(
      [
        'Gläser in Schwarz-Rot-Gold.\n\nDer Originalkarton ist vorhanden.',
        '• Inhalt: 3 Willy-Becher\n• Material: Glas',
        'Zustand: Kaum genutzt',
        'Lieferumfang wie abgebildet.\nNur Abholung.\nDer Artikel wird privat ohne Garantie oder Gewährleistung verkauft.'
      ].join('\n\n')
    )
    const bare = kleinanzeigenAd({ ...offer, bullets: [], description: '', conditionText: '' })
    expect(bare.description.startsWith('Lieferumfang wie abgebildet.\nNur Abholung.')).toBe(true)
    expect(kleinanzeigenAd({ ...offer, description: 'x'.repeat(5000) }).description).toHaveLength(
      4000
    )
  })
})

describe('kleinanzeigenPrice', () => {
  it('takes the estimated market value in whole euros, never the start price', () => {
    expect(kleinanzeigenPrice(offer)).toBe(25)
    expect(kleinanzeigenPrice({ priceProposal: null, buyNowPriceEur: 39.5 })).toBe(40)
    expect(kleinanzeigenPrice({ priceProposal: null, buyNowPriceEur: null })).toBeNull()
    expect(
      kleinanzeigenPrice({ priceProposal: { ...proposal, marketValueEur: 0 }, buyNowPriceEur: 9 })
    ).toBeNull()
  })
})

describe('an offer made for Kleinanzeigen (Id 39)', () => {
  it('takes the price of its Preis step, not the proposal', () => {
    const ad = { platform: 'kleinanzeigen', priceProposal: proposal } as const
    expect(kleinanzeigenPrice({ ...ad, buyNowPriceEur: 18 })).toBe(18)
    expect(kleinanzeigenPrice({ ...ad, buyNowPriceEur: null })).toBeNull()
    expect(kleinanzeigenAd({ ...offer, ...ad, buyNowPriceEur: 18 }).priceEur).toBe(18)
  })
  it('offers exactly the four conditions of the form, "Gut" preselected', () => {
    expect(KA_CONDITIONS.map((c) => [c.name, kleinanzeigenCondition(c.id)])).toEqual([
      ['Neu', 'new'],
      ['Sehr gut', 'like_new'],
      ['Gut', 'ok'],
      ['In Ordnung', 'alright']
    ])
    expect(kleinanzeigenCondition(KA_DEFAULT_CONDITION)).toBe('ok')
  })
})

describe('kleinanzeigenCondition', () => {
  it('maps the eBay condition to the four steps', () => {
    expect(kleinanzeigenCondition('1000')).toBe('new')
    expect(kleinanzeigenCondition('1500')).toBe('new')
    expect(kleinanzeigenCondition('2750')).toBe('like_new')
    expect(kleinanzeigenCondition('4000')).toBe('like_new')
    expect(kleinanzeigenCondition('3000')).toBe('ok')
    expect(kleinanzeigenCondition('5000')).toBe('ok')
    expect(kleinanzeigenCondition('6000')).toBe('alright')
  })
  it('leaves a defective or unknown condition to me', () => {
    expect(kleinanzeigenCondition('7000')).toBeNull()
    expect(kleinanzeigenCondition(null)).toBeNull()
    expect(kleinanzeigenCondition('abc')).toBeNull()
  })
})

describe('kleinanzeigenProblems', () => {
  it('needs a title and a picture, nothing else', () => {
    expect(kleinanzeigenProblems({ title: 'Säge', pictureIds: ['a'] })).toEqual([])
    expect(kleinanzeigenProblems({ title: ' ', pictureIds: [] })).toEqual([
      'Kein Titel.',
      'Keine Bilder.'
    ])
  })
})

describe('publishedAdId', () => {
  it('reads the ad number from the confirmation page only', () => {
    const base = 'https://www.kleinanzeigen.de/p-anzeige-aufgeben-bestaetigung.html'
    expect(publishedAdId(`${base}?adId=3141592653`)).toBe('3141592653')
    expect(publishedAdId(`${base}?uuid=x&adId=42&trackingId=y`)).toBe('42')
    expect(publishedAdId(`${base}?uuid=x`)).toBeNull()
    expect(
      publishedAdId('https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html?adId=42')
    ).toBeNull()
    expect(
      publishedAdId('https://evil.example/p-anzeige-aufgeben-bestaetigung.html?adId=4')
    ).toBeNull()
  })
})
