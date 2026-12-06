import { describe, expect, it } from 'vitest'
import {
  FINN_CONDITIONS,
  FINN_DEFAULT_CONDITION,
  FINN_NO_SHIPPING_LABEL,
  FINN_PACKAGE_SIZES,
  FINN_START_URL,
  FINN_TITLE_MAX,
  finnAd,
  finnAdUrl,
  finnDraftUrl,
  finnPackageSize,
  finnPage,
  finnProblems
} from './finn'
import type { NokPriceProposal } from './types'

const proposal: NokPriceProposal = {
  marketValueNok: 450,
  packageSize: 'litenPluss',
  reasoning: 'Brukt treningstrøye, god stand.',
  createdAt: '2026-12-06T10:00:00.000Z'
}
const offer = {
  title:
    'Castore Oracle Red Bull Racing treningstrøye XL marineblå langermet med glidelås i halsen',
  bullets: ['Merke: Castore', ' ', 'Størrelse: XL'],
  description: 'Treningstrøye fra Red Bull Racing.\n\n75 % nylon, 25 % elastan.',
  conditionText: 'Lite brukt',
  conditionId: '3',
  priceNok: 449.6,
  finnHandover: 'pickup' as const,
  finnPackageSize: null,
  priceProposalNok: proposal,
  pictureIds: ['a']
}

describe('FINN_CONDITIONS', () => {
  it("has the five values of FINN's Tilstand select, Pent brukt preselected", () => {
    expect(FINN_CONDITIONS.map((c) => c.id)).toEqual(['1', '2', '3', '4', '5'])
    expect(FINN_CONDITIONS.find((c) => c.id === FINN_DEFAULT_CONDITION)?.name).toBe(
      'Pent brukt - I god stand'
    )
  })
})

describe('FINN_PACKAGE_SIZES', () => {
  it("has FINN's labels, smallest first", () => {
    expect(FINN_PACKAGE_SIZES.map((p) => p.label)).toEqual([
      'Liten',
      'Liten Pluss',
      'Medium',
      'Stor',
      'Ekstra stor'
    ])
    expect(FINN_PACKAGE_SIZES.map((p) => p.maxKg)).toEqual([5, 5, 10, 20, 35])
    expect(FINN_PACKAGE_SIZES[0].cm).toEqual({ length: 35, width: 25, height: 12 })
    expect(FINN_NO_SHIPPING_LABEL).toBe('Jeg kan ikke sende varen')
  })
})

describe('finnPackageSize', () => {
  const fiks = { ...offer, finnHandover: 'fiksFerdig' as const }
  it('takes my choice, else the size the AI proposed', () => {
    expect(finnPackageSize(fiks)).toBe('litenPluss')
    expect(finnPackageSize({ ...fiks, finnPackageSize: 'stor' })).toBe('stor')
    expect(finnPackageSize({ ...fiks, priceProposalNok: null })).toBeNull()
    expect(
      finnPackageSize({ ...fiks, priceProposalNok: { ...proposal, packageSize: null } })
    ).toBeNull()
  })
  it('has none with pickup only', () => {
    expect(finnPackageSize(offer)).toBeNull()
    expect(finnPackageSize({ ...offer, finnPackageSize: 'stor' })).toBeNull()
  })
})

describe('finnAd', () => {
  it('cuts the title to 80 characters at a word', () => {
    const { title } = finnAd(offer)
    expect(title).toBe(
      'Castore Oracle Red Bull Racing treningstrøye XL marineblå langermet med glidelås'
    )
    expect(title.length).toBeLessThanOrEqual(FINN_TITLE_MAX)
    expect(finnAd({ ...offer, title: ' Hettegenser ' }).title).toBe('Hettegenser')
  })

  it('writes plain Norwegian text, the private-sale line last', () => {
    expect(finnAd(offer).description).toBe(
      [
        'Treningstrøye fra Red Bull Racing.\n\n75 % nylon, 25 % elastan.',
        '• Merke: Castore\n• Størrelse: XL',
        'Tilstand: Lite brukt',
        'Det som vises på bildene, følger med.\nMå hentes.\nPrivat salg. Selges som den er.'
      ].join('\n\n')
    )
    const bare = finnAd({ ...offer, bullets: [], description: '', conditionText: '' })
    expect(bare.description).toBe(
      'Det som vises på bildene, følger med.\nMå hentes.\nPrivat salg. Selges som den er.'
    )
  })

  it('names the condition once when a bullet point already does (Id 6)', () => {
    const { description } = finnAd({ ...offer, bullets: ['Merke: Castore', 'Tilstand: brukt'] })
    expect(description.match(/Tilstand/g)).toHaveLength(1)
    expect(description).toContain('• Merke: Castore\n• Tilstand: Lite brukt\n\nDet som vises')
  })

  it('says how it is handed over', () => {
    const fiks = finnAd({ ...offer, finnHandover: 'fiksFerdig' })
    expect(fiks.description).toContain('\nKan sendes med Fiks ferdig eller hentes.\n')
    expect(fiks.handover).toBe('fiksFerdig')
    expect(fiks.packageSize).toBe('litenPluss')
    expect(finnAd(offer)).toMatchObject({ handover: 'pickup', packageSize: null })
  })

  it('takes the price in whole NOK, none below one krone', () => {
    expect(finnAd(offer).priceNok).toBe(450)
    expect(finnAd({ ...offer, priceNok: null }).priceNok).toBeNull()
    expect(finnAd({ ...offer, priceNok: 0.4 }).priceNok).toBeNull()
  })

  it("takes only FINN's own condition values", () => {
    expect(finnAd(offer).condition).toBe('3')
    expect(finnAd({ ...offer, conditionId: '3000' }).condition).toBeNull()
    expect(finnAd({ ...offer, conditionId: null }).condition).toBeNull()
  })
})

describe('finnProblems', () => {
  it('needs a title and pictures', () => {
    expect(finnProblems(offer)).toEqual([])
    expect(finnProblems({ ...offer, title: ' ', pictureIds: [] })).toEqual([
      'Ingen tittel.',
      'Ingen bilder.'
    ])
  })
  it('needs a package size for Fiks ferdig', () => {
    const fiks = { ...offer, finnHandover: 'fiksFerdig' as const }
    expect(finnProblems(fiks)).toEqual([])
    expect(finnProblems({ ...fiks, priceProposalNok: null })).toEqual([
      'Ingen pakkestørrelse for Fiks ferdig.'
    ])
  })
})

describe('addresses of an ad on FINN', () => {
  it('builds the draft and the ad address from the FINN-kode', () => {
    expect(finnDraftUrl('482271691')).toBe('https://www.finn.no/recommerce/create/482271691')
    expect(finnAdUrl('482271691')).toBe('https://www.finn.no/recommerce/forsale/item/482271691')
  })

  it("knows the start page and the form's three pages", () => {
    expect(finnPage(FINN_START_URL)).toEqual({ page: 'start', finnkode: null })
    expect(finnPage('https://www.finn.no/create-item/start/')).toEqual({
      page: 'start',
      finnkode: null
    })
    expect(finnPage(finnDraftUrl('482271691'))).toEqual({ page: 'torget', finnkode: '482271691' })
    expect(finnPage('https://www.finn.no/recommerce/create/482271691?editMode=false#x')).toEqual({
      page: 'torget',
      finnkode: '482271691'
    })
    expect(finnPage('https://www.finn.no/recommerce/delivery/482271691?editMode=false')).toEqual({
      page: 'delivery',
      finnkode: '482271691'
    })
    expect(
      finnPage('https://www.finn.no/recommerce/choose-products?adId=482271691&funnel=recommerce')
    ).toEqual({ page: 'products', finnkode: '482271691' })
    expect(
      finnPage('https://www.finn.no/recommerce/choose-products?funnel=recommerce&adId=482271691')
    ).toEqual({ page: 'products', finnkode: '482271691' })
    expect(finnPage('https://www.finn.no/recommerce/choose-products?funnel=recommerce')).toEqual({
      page: 'products',
      finnkode: null
    })
  })

  it('knows nothing else', () => {
    for (const url of [
      'https://www.finn.no/',
      'https://www.finn.no/auth/login',
      'https://login.vend.no/authn/email-login',
      'https://www.finn.no/recommerce/forsale/item/482271691',
      'https://www.finn.no/recommerce/create/',
      'https://www.finn.no/recommerce/create/abc',
      'https://www.finn.no/recommerce/create/482271691/extra',
      'https://finn.no/recommerce/create/482271691',
      'https://www.finn.no.example.com/recommerce/create/482271691',
      'http://www.finn.no/recommerce/create/482271691',
      'https://example.com/create-item/start',
      'about:blank',
      'not a url',
      ''
    ]) {
      expect(finnPage(url), url).toBeNull()
    }
  })
})
