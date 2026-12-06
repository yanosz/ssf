import type { Platform } from './types'

/**
 * The language of a place to sell (Id 40): German for ebay.de and Kleinanzeigen, Norwegian
 * (Bokmål) for everything about finn.no, never mixed. What belongs to no place is German.
 */
export type Lang = 'de' | 'nb'

/** An offer file from before the views has no platform: an eBay offer, so German. */
export function langOf(platform: Platform | undefined): Lang {
  return platform === 'finn' ? 'nb' : 'de'
}
