import { describe, expect, it } from 'vitest'
import {
  buildGetHandlingXml,
  buildReviseHandlingXml,
  handlingDaysOf,
  shippingDetailsXml
} from './handlingTime'
import { parseTradingResponse } from './xml'

/** GetItem with the selectors of buildGetHandlingXml, as the sandbox answered on 2026-12-09. */
const answer = (shipping: string, rest = '<DispatchTimeMax>5</DispatchTimeMax>'): string =>
  `<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ListingDetails><StartTime>2026-12-09T12:25:45.000Z</StartTime></ListingDetails><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Active</ListingStatus></SellingStatus><ShippingDetails><ApplyShippingDiscount>false</ApplyShippingDiscount><CalculatedShippingRate><WeightMajor measurementSystem="Metric" unit="kg">0</WeightMajor></CalculatedShippingRate>${shipping}<ThirdPartyCheckout>false</ThirdPartyCheckout></ShippingDetails>${rest}</Item></GetItemResponse>`
const DHL =
  '<ShippingServiceOptions><ShippingService>DE_DHLPaket</ShippingService><ShippingServiceCost currencyID="EUR">7.69</ShippingServiceCost><ShippingServicePriority>1</ShippingServicePriority><ExpeditedService>false</ExpeditedService><ShippingTimeMin>1</ShippingTimeMin><ShippingTimeMax>2</ShippingTimeMax></ShippingServiceOptions>'
const PICKUP =
  '<ShippingServiceOptions><ShippingService>DE_Pickup</ShippingService><ShippingServiceCost currencyID="EUR">0.0</ShippingServiceCost><ShippingServicePriority>2</ShippingServicePriority><ExpeditedService>false</ExpeditedService></ShippingServiceOptions>'
const FLAT = '<ShippingType>Flat</ShippingType>'
const item = parseTradingResponse(answer(DHL + PICKUP + FLAT))

describe('buildGetHandlingXml', () => {
  it('asks for the handling time, the shipping options and the status', () => {
    const xml = buildGetHandlingXml('110592087141')
    expect(xml).toContain('<ItemID>110592087141</ItemID>')
    for (const selector of ['DispatchTimeMax', 'ShippingDetails', 'ListingStatus', 'QuantitySold'])
      expect(xml).toContain(`<OutputSelector>${selector}</OutputSelector>`)
  })
})

describe('handlingDaysOf', () => {
  it('reads the business days, 0 included', () => {
    expect(handlingDaysOf(item)).toBe(5)
    expect(
      handlingDaysOf(parseTradingResponse(answer(FLAT, '<DispatchTimeMax>0</DispatchTimeMax>')))
    ).toBe(0)
  })
  it('is null when eBay names none', () => {
    expect(handlingDaysOf(parseTradingResponse(answer(FLAT, '')))).toBeNull()
  })
})

describe('shippingDetailsXml', () => {
  it('gives back the options eBay has: priority, service and price, nothing else', () => {
    expect(shippingDetailsXml(item)).toBe(
      '<ShippingDetails><ShippingType>Flat</ShippingType>' +
        '<ShippingServiceOptions><ShippingServicePriority>1</ShippingServicePriority><ShippingService>DE_DHLPaket</ShippingService><ShippingServiceCost>7.69</ShippingServiceCost></ShippingServiceOptions>' +
        '<ShippingServiceOptions><ShippingServicePriority>2</ShippingServicePriority><ShippingService>DE_Pickup</ShippingService><ShippingServiceCost>0.00</ShippingServiceCost></ShippingServiceOptions>' +
        '</ShippingDetails>'
    )
  })
  it('refuses shipping the app does not make itself', () => {
    const international =
      '<InternationalShippingServiceOption><ShippingService>DE_DHLPaketInternational</ShippingService><ShippingServiceCost currencyID="EUR">17.99</ShippingServiceCost><ShipToLocation>Europe</ShipToLocation></InternationalShippingServiceOption>'
    expect(() =>
      shippingDetailsXml(parseTradingResponse(answer(DHL + international + FLAT)))
    ).toThrow(/von Hand geändert/)
    expect(() =>
      shippingDetailsXml(
        parseTradingResponse(answer(DHL + '<ShippingType>Calculated</ShippingType>'))
      )
    ).toThrow(/von Hand geändert/)
  })
  it('refuses an answer without a shipping type as one without shipping', () => {
    expect(() => shippingDetailsXml(parseTradingResponse(answer(DHL)))).toThrow(
      /keine Versandarten/
    )
  })
  it('refuses a listing without shipping options', () => {
    expect(() => shippingDetailsXml(parseTradingResponse(answer(FLAT)))).toThrow(
      /keine Versandarten/
    )
  })
})

describe('buildReviseHandlingXml', () => {
  it('sends the handling time together with the shipping options', () => {
    const xml = buildReviseHandlingXml('110592087141', 0, shippingDetailsXml(item))
    expect(xml).toContain(
      '<Item><ItemID>110592087141</ItemID><DispatchTimeMax>0</DispatchTimeMax><ShippingDetails>'
    )
    expect(xml).toContain('<ShippingService>DE_DHLPaket</ShippingService>')
    expect(xml).toMatch(/<\/ShippingDetails><\/Item><\/ReviseItemRequest>$/)
  })
})
