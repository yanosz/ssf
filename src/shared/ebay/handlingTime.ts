import { tag, tagValue, type TradingResponse } from './xml'

/**
 * Changing the handling time of a listing that is on eBay (Id 41). ReviseItem with
 * DispatchTimeMax alone answers Success and changes nothing (sandbox, 2026-12-09,
 * docs/spikes/ebay-api.md): the shipping options have to go along, and they go exactly as eBay
 * has them, so nothing but the handling time changes.
 */

/** GetItem for what the page needs: handling time, shipping options, and whether it still runs. */
export function buildGetHandlingXml(itemId: string): string {
  const selectors = [
    'DispatchTimeMax',
    'ShippingDetails',
    'ListingStatus',
    'QuantitySold',
    'StartTime'
  ]
  return `<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${tag('ItemID', itemId)}${selectors.map((s) => tag('OutputSelector', s)).join('')}</GetItemRequest>`
}

/** The handling time (business days) a GetItem answer names; null when it names none. */
export function handlingDaysOf(item: TradingResponse): number | null {
  const value = item.get('DispatchTimeMax')
  return value !== null && /^\d+$/.test(value) ? Number(value) : null
}

/**
 * The `<ShippingDetails>` to send back, built from a GetItem answer: the options the listing has
 * (priority, service, price), nothing added. Throws in plain German for shipping the app does
 * not make itself (international options, calculated rates): rebuilding that could lose
 * something, so such a listing is changed on ebay.de.
 */
export function shippingDetailsXml(item: TradingResponse): string {
  const type = item.get('ShippingType')
  const options = item.all('ShippingServiceOptions').map((option) => ({
    priority: tagValue(option, 'ShippingServicePriority'),
    service: tagValue(option, 'ShippingService'),
    cost: tagValue(option, 'ShippingServiceCost')
  }))
  if (!type || options.length === 0 || options.some((o) => !o.service || o.cost === null)) {
    throw new Error('eBay nennt für dieses Angebot keine Versandarten.')
  }
  if (item.all('InternationalShippingServiceOption').length > 0 || type !== 'Flat') {
    throw new Error(
      'Der Versand dieses Angebots wurde bei eBay von Hand geändert (internationaler oder berechneter Versand). Bitte die Bearbeitungszeit dort ändern.'
    )
  }
  return `<ShippingDetails>${tag('ShippingType', type)}${options
    .map(
      (o, i) =>
        `<ShippingServiceOptions>${tag('ShippingServicePriority', o.priority ?? i + 1)}${tag('ShippingService', o.service)}${tag('ShippingServiceCost', Number(o.cost).toFixed(2))}</ShippingServiceOptions>`
    )
    .join('')}</ShippingDetails>`
}

/** ReviseItem with the handling time and the shipping options of `shippingDetailsXml`. */
export function buildReviseHandlingXml(itemId: string, days: number, shippingXml: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><ReviseItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}<Item>${tag('ItemID', itemId)}${tag('DispatchTimeMax', days)}${shippingXml}</Item></ReviseItemRequest>`
}
