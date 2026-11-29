import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  missingRequiredAspects,
  requiredAspectNames,
  requiredAspectsOf,
  toCategoryAspects
} from './aspects'

describe('toCategoryAspects', () => {
  it('maps eBay answer to the small shape, in eBay order', () => {
    const aspects = toCategoryAspects({
      aspects: [
        {
          localizedAspectName: 'Produktart',
          aspectConstraint: {
            aspectRequired: true,
            aspectUsage: 'RECOMMENDED',
            aspectMode: 'FREE_TEXT',
            itemToAspectCardinality: 'SINGLE'
          },
          aspectValues: [{ localizedValue: 'Webdesign und DTP' }]
        },
        {
          localizedAspectName: 'Maßeinheit',
          aspectConstraint: { aspectUsage: 'OPTIONAL', aspectMode: 'SELECTION_ONLY' }
        },
        {
          localizedAspectName: 'Sprache',
          aspectConstraint: { aspectUsage: 'RECOMMENDED', itemToAspectCardinality: 'MULTI' }
        }
      ]
    })
    expect(aspects).toEqual([
      {
        name: 'Produktart',
        required: true,
        recommended: true,
        selectionOnly: false,
        multi: false,
        values: ['Webdesign und DTP']
      },
      {
        name: 'Maßeinheit',
        required: false,
        recommended: false,
        selectionOnly: true,
        multi: false,
        values: []
      },
      {
        name: 'Sprache',
        required: false,
        recommended: true,
        selectionOnly: false,
        multi: true,
        values: []
      }
    ])
    expect(toCategoryAspects({})).toEqual([])
  })
})

describe('required specifics', () => {
  const offer = {
    ebayCategory: { id: '185', path: 'Software' },
    requiredAspects: { categoryId: '185', names: ['Marke', 'Produktart'] },
    aspects: [
      { name: ' marke ', value: 'Adobe' },
      { name: 'Produktart', value: ' ' }
    ]
  } as unknown as Offer

  it('lists the required names of the category', () => {
    expect(
      requiredAspectsOf(
        '139971',
        toCategoryAspects({
          aspects: [
            { localizedAspectName: 'Marke', aspectConstraint: { aspectRequired: true } },
            { localizedAspectName: 'Farbe' },
            { localizedAspectName: 'Modell', aspectConstraint: { aspectRequired: true } }
          ]
        })
      )
    ).toEqual({ categoryId: '139971', names: ['Marke', 'Modell'] })
  })
  it('reports missing or empty ones, names compared case-insensitively', () => {
    expect(missingRequiredAspects(offer)).toEqual(['Produktart'])
    expect(
      missingRequiredAspects({
        ...offer,
        aspects: [...offer.aspects, { name: 'PRODUKTART', value: 'DTP' }]
      })
    ).toEqual([])
  })
  it('knows nothing without a list or with the list of another category', () => {
    expect(missingRequiredAspects({ ...offer, requiredAspects: undefined })).toEqual([])
    expect(missingRequiredAspects({ ...offer, ebayCategory: { id: '1', path: 'x' } })).toEqual([])
    expect(requiredAspectNames({ ...offer, ebayCategory: null })).toEqual([])
  })
})
