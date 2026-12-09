import { describe, expect, it } from 'vitest'
import { errorText, escapeXml, parseTradingResponse, tag, tagValue } from './xml'

describe('tag / escapeXml', () => {
  it('escapes and skips empty values', () => {
    expect(tag('Title', 'A & B <c>')).toBe('<Title>A &amp; B &lt;c&gt;</Title>')
    expect(tag('X', null)).toBe('')
    expect(tag('X', 0)).toBe('<X>0</X>')
    expect(escapeXml('"q"')).toBe('&quot;q&quot;')
  })
})

describe('parseTradingResponse', () => {
  const xml = `<?xml version="1.0"?><AddItemResponse xmlns="urn:ebay:apis:eBLBaseComponents">
    <Ack>Warning</Ack><ItemID>110591468100</ItemID><EndTime>2026-11-18T11:58:00.000Z</EndTime>
    <Errors><ShortMessage>Bild klein</ShortMessage><LongMessage>Bilder &amp; mehr: mindestens 1000 Pixel.</LongMessage><ErrorCode>21916587</ErrorCode><SeverityCode>Warning</SeverityCode></Errors>
    <Errors><ShortMessage>Kategorie</ShortMessage><LongMessage>Der Zustand ist ungültig.</LongMessage><ErrorCode>21916884</ErrorCode><SeverityCode>Error</SeverityCode></Errors>
    </AddItemResponse>`
  const r = parseTradingResponse(xml)
  it('reads ack, tags and both error kinds', () => {
    expect(r.ack).toBe('Warning')
    expect(r.get('ItemID')).toBe('110591468100')
    expect(r.get('Missing')).toBeNull()
    expect(r.errors).toHaveLength(2)
    expect(r.errors[0]).toEqual({
      code: '21916587',
      severity: 'Warning',
      message: 'Bilder & mehr: mindestens 1000 Pixel.'
    })
    expect(errorText(r)).toBe('Der Zustand ist ungültig.')
  })
  it('treats garbage as failure', () => {
    expect(parseTradingResponse('<html>Bad Request</html>').ack).toBe('Failure')
  })
  it('reads a tag with attributes and every block of a repeated tag', () => {
    const r = parseTradingResponse(
      '<R><Ack>Success</Ack><Opt><Service>DE_DHLPaket</Service><ServiceCost currencyID="EUR">7.69</ServiceCost></Opt><Opt><Service>DE_Pickup</Service></Opt></R>'
    )
    expect(r.get('ServiceCost')).toBe('7.69')
    expect(r.get('Service')).toBe('DE_DHLPaket')
    expect(r.all('Opt')).toHaveLength(2)
    expect(tagValue(r.all('Opt')[1], 'Service')).toBe('DE_Pickup')
    expect(r.all('Missing')).toEqual([])
  })
})
