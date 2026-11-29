import { describe, expect, it } from 'vitest'
import { plainChromeUserAgent } from './userAgent'

const chrome =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.7444.59 Safari/537.36'

describe('plainChromeUserAgent', () => {
  it('drops the app and Electron tokens', () => {
    const electron =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ebay-sell/0.1.0 Chrome/142.0.7444.59 Electron/44.9.3 Safari/537.36'
    expect(plainChromeUserAgent(electron)).toBe(chrome)
  })
  it('leaves a plain Chrome user agent and anything unexpected alone', () => {
    expect(plainChromeUserAgent(chrome)).toBe(chrome)
    expect(plainChromeUserAgent('curl/8.7.1')).toBe('curl/8.7.1')
  })
})
