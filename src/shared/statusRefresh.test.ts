import { describe, expect, it } from 'vitest'
import { changeLine, failureText, statusChanges } from './statusRefresh'
import type { Offer } from './types'

type Snapshot = Parameters<typeof statusChanges>[0][number]

function offer(
  id: string,
  title: string,
  status: Offer['status'],
  itemId: string | null = '1'
): Snapshot {
  return {
    id,
    title,
    status,
    kleinanzeigen: null,
    finn: null,
    ebay: { itemId, url: null, scheduledFor: null, liveSince: null, pictureUrls: [] }
  }
}

describe('what the start refresh changed (Id 9)', () => {
  it('names each offer whose ebay.de status changed, with the labels of the ebay.de view', () => {
    const before = [
      offer('a', 'Crofton Besteckset', 'ended', '147705036807'),
      offer('b', 'Lampe', 'live', '2'),
      offer('c', 'Buch', 'scheduled', '3')
    ]
    const after = [
      offer('c', 'Buch', 'deleted', '3'),
      offer('b', 'Lampe', 'live', '2'),
      offer('a', 'Crofton Besteckset', 'sold', '147800000001')
    ]
    expect(statusChanges(before, after)).toEqual([
      { id: 'a', title: 'Crofton Besteckset', from: 'Beendet', to: 'Verkauft', relisted: true },
      { id: 'c', title: 'Buch', from: 'Geplant', to: 'Bei eBay gelöscht', relisted: false }
    ])
  })

  it('counts a relist as a change even when the status reads the same', () => {
    const changes = statusChanges(
      [offer('a', 'DVD', 'ended', '1')],
      [offer('a', 'DVD', 'ended', '2')]
    )
    expect(changes).toEqual([
      { id: 'a', title: 'DVD', from: 'Beendet', to: 'Beendet', relisted: true }
    ])
  })

  it('leaves out unchanged offers and offers that came or went meanwhile', () => {
    expect(
      statusChanges(
        [offer('a', 'DVD', 'live'), offer('gone', 'Weg', 'live')],
        [offer('a', 'DVD', 'live'), offer('new', 'Neu', 'draft', null)]
      )
    ).toEqual([])
  })

  it('says a change in plain German, with a placeholder for an offer without a title', () => {
    const [change] = statusChanges(
      [offer('a', ' I Robot DVD ', 'ended', '1')],
      [offer('a', ' I Robot DVD ', 'live', '2')]
    )
    expect(changeLine(change, 'Ohne Titel')).toBe('I Robot DVD: Beendet → Online (neu eingestellt)')
    expect(changeLine({ ...change, title: '', relisted: false }, 'Ohne Titel')).toBe(
      'Ohne Titel: Beendet → Online'
    )
  })
})

describe('what the start refresh could not ask (Id 9)', () => {
  it('says how many offers and the first reason', () => {
    expect(failureText(1, 13, 'HTTP 503')).toBe(
      '1 von 13 Angeboten konnte bei eBay nicht abgefragt werden: HTTP 503'
    )
    expect(failureText(3, 13, 'HTTP 503')).toBe(
      '3 von 13 Angeboten konnten bei eBay nicht abgefragt werden: HTTP 503'
    )
  })

  it('says plainly when eBay could not be asked at all', () => {
    expect(failureText(13, 13, 'Nicht bei eBay angemeldet (Einstellungen).')).toBe(
      'eBay konnte nicht gefragt werden: Nicht bei eBay angemeldet (Einstellungen).'
    )
  })
})
