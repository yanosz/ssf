import { describe, expect, it } from 'vitest'
import { MESSAGES } from './messages'

describe('MESSAGES', () => {
  it('has every message in both languages', () => {
    expect(Object.keys(MESSAGES.nb).sort()).toEqual(Object.keys(MESSAGES.de).sort())
  })
  it('keeps the German messages word for word', () => {
    const de = MESSAGES.de
    expect(de.costCap('5,01 USD', '5,00 USD')).toBe(
      'Kostenlimit erreicht: 5,01 USD von 5,00 USD für diesen Artikel.'
    )
    expect(de.picturesMissing).toBe('Bilder fehlen oder sind nicht mehr im Ordner.')
    expect(de.pictureGone).toBe('Ein Bild ist nicht mehr im Ordner.')
    expect(de.apiKeyMissing).toBe('Anthropic API-Schlüssel fehlt (Einstellungen > Schlüssel).')
    expect(de.refused).toBe('Die KI hat die Anfrage abgelehnt.')
    expect(de.noUsableAnswer('max_tokens')).toBe(
      'Keine verwertbare Antwort (stop_reason max_tokens).'
    )
    expect(de.pictureUnreadable('a.jpg')).toBe('Bild nicht lesbar: a.jpg')
    expect(de.phonePortBusy(47853)).toBe(
      'Der Empfang für das Handy (Port 47853) ist schon belegt, vermutlich läuft SSF ein zweites ' +
        'Mal. Das andere SSF beenden und dieses neu starten.'
    )
    expect(de.phoneNotStarted(undefined)).toBe(
      'Der Empfang für das Handy ist nicht gestartet. SSF neu starten.'
    )
    expect(de.phoneOffline).toBe(
      'Dieser Mac ist gerade mit keinem Netzwerk verbunden. Mit dem WLAN verbinden, dann ' +
        '„Handy verbinden“ nochmal öffnen.'
    )
    expect(de.researchClosed).toBe('Das Recherche-Fenster ist nicht offen.')
    expect(de.heicUnsupported('a.heic')).toBe(
      'HEIC kann auf dieser Plattform nicht konvertiert werden: a.heic'
    )
  })
  it('speaks Norwegian for finn.no, naming the German screen by its name', () => {
    const nb = MESSAGES.nb
    expect(nb.costCap('5,01 USD', '5,00 USD')).toBe(
      'Kostnadsgrensen er nådd: 5,01 USD av 5,00 USD for denne varen.'
    )
    expect(nb.apiKeyMissing).toBe('Anthropic API-nøkkel mangler (Einstellungen > Schlüssel).')
    expect(nb.sameAsPicture(2)).toBe('Viser nesten det samme som bilde 2')
  })
})
