/**
 * True for a product number as printed under a barcode: EAN-13, EAN-8, UPC-A (12 digits) or
 * GTIN-14, digits only, with a correct check digit. A barcode reader also returns other codes
 * (shipping labels, internal numbers); only these are worth looking up.
 */
export function isProductNumber(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false
  let sum = 0
  // from the right: the check digit counts once, its neighbour three times, and so on
  for (let i = 0; i < code.length; i++) {
    const digit = code.charCodeAt(code.length - 1 - i) - 48
    sum += i % 2 === 0 ? digit : digit * 3
  }
  return sum % 10 === 0
}
