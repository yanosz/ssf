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
  it('rejects numbers a shop made up for itself', () => {
    // on the box of the DFB glasses; on eBay the same digits are a Citroën part number
    expect(isProductNumber('23162655')).toBe(false)
    expect(isProductNumber('2000000000008')).toBe(false)
    expect(isProductNumber('0212345678909')).toBe(false)
    expect(isProductNumber('212345678909')).toBe(false) // UPC-A, the same number
    expect(isProductNumber('0412345678903')).toBe(false)
  })
})
