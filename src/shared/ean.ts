/**
 * True for a product number as printed under a barcode: EAN-13, EAN-8, UPC-A (12 digits) or
 * GTIN-14, digits only, with a correct check digit. A barcode reader also returns other codes
 * (shipping labels, internal numbers); only these are worth looking up.
 *
 * Numbers a shop makes up for itself are left out: GS1 keeps the prefixes 02, 04 and 20 to 29
 * (EAN-8: a leading 2) for use inside one company, e.g. a discounter's own article number. They
 * are valid barcodes but name a different thing in every shop, so a lookup finds nonsense.
 */
export function isProductNumber(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false
  let sum = 0
  // from the right: the check digit counts once, its neighbour three times, and so on
  for (let i = 0; i < code.length; i++) {
    const digit = code.charCodeAt(code.length - 1 - i) - 48
    sum += i % 2 === 0 ? digit : digit * 3
  }
  if (sum % 10 !== 0) return false
  if (code.length === 8) return code[0] !== '2'
  const prefix = code.padStart(13, '0').slice(-13).slice(0, 2)
  return prefix !== '02' && prefix !== '04' && prefix[0] !== '2'
}
