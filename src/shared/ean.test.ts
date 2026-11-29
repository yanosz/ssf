import { describe, expect, it } from 'vitest'
import { isProductNumber } from './ean'

describe('isProductNumber', () => {
  it('accepts EAN-13, EAN-8, UPC-A and GTIN-14 with a correct check digit', () => {
    expect(isProductNumber('4061459079890')).toBe(true) // read off the Casalux box
    expect(isProductNumber('4006381333931')).toBe(true)
    expect(isProductNumber('96385074')).toBe(true)
    expect(isProductNumber('036000291452')).toBe(true)
    expect(isProductNumber('14006381333938')).toBe(true)
  })
  it('rejects a wrong check digit, other lengths and non-digits', () => {
    expect(isProductNumber('4061459079891')).toBe(false)
    expect(isProductNumber('406145907989')).toBe(false)
    expect(isProductNumber('40614590798900')).toBe(false)
    expect(isProductNumber('1234567')).toBe(false)
    expect(isProductNumber('40614590A9890')).toBe(false)
    expect(isProductNumber('')).toBe(false)
  })
})
