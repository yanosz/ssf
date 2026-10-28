import { describe, expect, it } from 'vitest'
import { PRIVATE_SALE_LINE, SCOPE_LINE, composeDescription } from './listingText'

describe('composeDescription', () => {
  it('builds bullets, description, condition and the fixed lines', () => {
    const html = composeDescription({
      bullets: ['Marke: Skylar', ' ', 'Größe: XL'],
      description: 'Einteiler, gebraucht.\n\nZweiter Absatz',
      conditionText: 'Kleiner Fleck am Ärmel <links>'
    })
    expect(html).toContain('<li>Marke: Skylar</li>\n<li>Größe: XL</li>')
    expect(html).toContain('<p>Einteiler, gebraucht.</p>\n<p>Zweiter Absatz</p>')
    expect(html).toContain('<p>Zustand: Kleiner Fleck am Ärmel &lt;links&gt;</p>')
    expect(html.endsWith(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)).toBe(true)
  })
  it('omits empty parts but always has the fixed lines', () => {
    const html = composeDescription({ bullets: [], description: '', conditionText: '' })
    expect(html).toBe(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)
  })
})
