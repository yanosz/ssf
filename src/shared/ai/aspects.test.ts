import { describe, expect, it } from 'vitest'
import type { CategoryAspect, Offer } from '../types'
import {
  ASPECTS_SYSTEM_PROMPT,
  AspectFillSchema,
  PROMPT_REQUIRED_VALUES_MAX,
  PROMPT_VALUES_MAX,
  applyAspectFill,
  aspectsUserPrompt,
  hasAskedAspects,
  mergeAspects,
  normalizeAspectFill
} from './aspects'

const aspect = (name: string, rest: Partial<CategoryAspect> = {}): CategoryAspect => ({
  name,
  required: false,
  recommended: true,
  selectionOnly: false,
  multi: false,
  values: [],
  ...rest
})

const software: CategoryAspect[] = [
  aspect('Marke', {
    required: true,
    values: Array.from({ length: 200 }, (_, i) => (i === 0 ? 'Adobe' : `Marke ${i}`))
  }),
  aspect('Produktart', {
    required: true,
    values: ['Webdesign / HTML-Editoren', 'Webdesign und DTP']
  }),
  aspect('Sprache', { multi: true, values: ['Englisch', 'Deutsch'] }),
  aspect('Maßeinheit', { selectionOnly: true, values: ['Stück', 'Paar'] }),
  aspect('Farbe', { recommended: false, values: ['Rot'] }),
  aspect('EAN')
]

const offer = {
  identification: 'Adobe Flash Professional CS5.5 für Mac OS',
  title: 'Adobe Flash Professional CS5.5 Mac OS Vollversion',
  bullets: ['Sprache: Englisch', ''],
  description: 'Vollversion in der Retail-Box.',
  categoryPath: 'Software > Grafik',
  ebayCategory: { id: '185', path: 'Software > Web & Desktop Publishing' },
  aspects: [
    { name: 'Marke', value: 'Adobe' },
    { name: 'Plattform', value: 'Apple Mac' },
    { name: 'EAN', value: '5051254441465' }
  ]
} as unknown as Offer

describe('aspectsUserPrompt', () => {
  const prompt = aspectsUserPrompt(offer, software)
  it('carries the article facts and the current specifics', () => {
    expect(prompt).toContain('Kategorie: Software > Web & Desktop Publishing')
    expect(prompt).toContain('Artikel: Adobe Flash Professional CS5.5 für Mac OS')
    expect(prompt).toContain('- Sprache: Englisch')
    expect(prompt).toContain('- Plattform: Apple Mac')
  })
  it("lists eBay's required and recommended specifics with their rules", () => {
    expect(prompt).toContain(
      '- Produktart (Pflicht; Freitext), z.B.: "Webdesign / HTML-Editoren", "Webdesign und DTP"'
    )
    expect(prompt).toContain('- Sprache (empfohlen; mehrere Werte möglich; Freitext)')
    expect(prompt).toContain(
      '- Maßeinheit (empfohlen; nur Werte aus der Liste), Werte: "Stück", "Paar"'
    )
    // optional ones and the EAN (set from the barcode) are not asked for
    expect(prompt).not.toContain('- Farbe (')
    expect(prompt).not.toContain('- EAN (')
  })
  it('caps the values shown per specific, less tightly for required ones', () => {
    const max = PROMPT_REQUIRED_VALUES_MAX
    expect(prompt).toContain(`"Marke ${max - 1}" und ${200 - max} weitere`)
    expect(prompt).not.toContain(`"Marke ${max}"`)
    const colours = aspect('Farbe', { values: Array.from({ length: 100 }, (_, i) => `F${i}`) })
    const short = aspectsUserPrompt(offer, [colours])
    expect(short).toContain(`"F${PROMPT_VALUES_MAX - 1}" und ${100 - PROMPT_VALUES_MAX} weitere`)
    expect(short).not.toContain(`"F${PROMPT_VALUES_MAX}"`)
  })
  it('states the rules in the system prompt', () => {
    expect(ASPECTS_SYSTEM_PROMPT).toContain('Pflichtmerkmal')
    expect(ASPECTS_SYSTEM_PROMPT).toContain('Erfinde nichts')
    expect(ASPECTS_SYSTEM_PROMPT).toContain('höchstens 65 Zeichen')
    expect(ASPECTS_SYSTEM_PROMPT).toContain('", "')
  })
  it('asks only when there is something to ask', () => {
    expect(hasAskedAspects(software)).toBe(true)
    expect(hasAskedAspects([aspect('Farbe', { recommended: false }), aspect('EAN')])).toBe(false)
  })
})

describe('normalizeAspectFill', () => {
  it("keeps eBay's names and listed values where only those count", () => {
    const fill = AspectFillSchema.parse({
      aspects: [
        { name: 'produktart ', value: 'webdesign und dtp' },
        { name: 'Sprache', value: 'Englisch, Klingonisch ' },
        { name: 'Maßeinheit', value: 'Kilo' },
        { name: 'Lizenzart', value: 'Vollversion' },
        { name: 'EAN', value: '123' },
        { name: 'Marke', value: ' ' },
        { name: 'Produktart', value: 'doppelt' }
      ]
    })
    expect(normalizeAspectFill(fill, software)).toEqual([
      { name: 'Produktart', value: 'Webdesign und DTP' },
      { name: 'Sprache', value: 'Englisch, Klingonisch' }
    ])
  })
})

describe('mergeAspects', () => {
  it("puts eBay's specifics first, replaces same names, keeps the others and the EAN", () => {
    const merged = mergeAspects(
      [
        { name: 'Plattform', value: 'Apple Mac' },
        { name: ' MARKE', value: 'adobe' },
        { name: 'EAN', value: '5051254441465' },
        { name: 'Sprache', value: 'Englisch' }
      ],
      [
        { name: 'Produktart', value: 'Webdesign und DTP' },
        { name: 'Marke', value: 'Adobe' },
        { name: 'EAN', value: '999' }
      ],
      software
    )
    expect(merged).toEqual([
      { name: 'Marke', value: 'Adobe' },
      { name: 'Produktart', value: 'Webdesign und DTP' },
      { name: 'Sprache', value: 'Englisch' },
      { name: 'EAN', value: '5051254441465' },
      { name: 'Plattform', value: 'Apple Mac' }
    ])
  })
})

describe('applyAspectFill', () => {
  it('sets the specifics and the required names of the category', () => {
    const filled = applyAspectFill(offer, '185', software, [
      { name: 'Produktart', value: 'Webdesign und DTP' }
    ])
    expect(filled.requiredAspects).toEqual({ categoryId: '185', names: ['Marke', 'Produktart'] })
    expect(filled.aspects.map((a) => a.name)).toEqual(['Marke', 'Produktart', 'EAN', 'Plattform'])
  })
  it('changes nothing when the category changed meanwhile', () => {
    expect(applyAspectFill(offer, '139971', software, [{ name: 'Marke', value: 'X' }])).toBe(offer)
  })
})
