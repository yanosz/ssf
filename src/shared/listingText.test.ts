import { describe, expect, it } from 'vitest'
import { PRIVATE_SALE_LINE, SCOPE_LINE, composeDescription } from './listingText'

describe('composeDescription', () => {
  it('builds description, bullets, condition and the fixed lines, in this order', () => {
    const html = composeDescription({
      bullets: ['Marke: Skylar', ' ', 'Größe: XL'],
      description: 'Einteiler, gebraucht.\n\nZweiter Absatz',
      conditionText: 'Kleiner Fleck am Ärmel <links>'
    })
    expect(html).toContain('<li>Marke: Skylar</li>\n<li>Größe: XL</li>')
    expect(html).toContain('<p>Einteiler, gebraucht.</p>\n<p>Zweiter Absatz</p>')
    expect(html).toContain('<p>Zustand: Kleiner Fleck am Ärmel &lt;links&gt;</p>')
    expect(html.endsWith(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)).toBe(true)
    const order = ['<p>Einteiler', '<ul>', '<p>Zustand:', `<p>${SCOPE_LINE}`, PRIVATE_SALE_LINE]
    const positions = order.map((part) => html.indexOf(part))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(positions[0]).toBe(0)
  })
  it('omits empty parts but always has the fixed lines', () => {
    const html = composeDescription({ bullets: [], description: '', conditionText: '' })
    expect(html).toBe(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)
  })
  it('ends with the private-sale disclaimer in its exact wording, exactly once', () => {
    const disclaimer = '<p>Der Artikel wird privat ohne Garantie oder Gewährleistung verkauft.</p>'
    for (const offer of [
      { bullets: [], description: '', conditionText: '' },
      { bullets: ['Marke: Skylar'], description: 'Einteiler, gebraucht.', conditionText: 'Gut' }
    ]) {
      const html = composeDescription(offer)
      expect(html.endsWith(disclaimer)).toBe(true)
      expect(html.split(disclaimer)).toHaveLength(2)
    }
  })
})
