import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { PhoneUploadInfo } from '@shared/types'
import { api } from '../api'

interface Props {
  onClose: () => void
}

/**
 * "Handy verbinden" (Id 29): QR code and URL of the upload page. A small floating panel, so the
 * Bilder page keeps fitting the window (Id 28).
 */
export function PhonePanel({ onClose }: Props): React.JSX.Element {
  const [info, setInfo] = useState<PhoneUploadInfo | null>(null)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.phoneUploadInfo().then(async (loaded) => {
      if (!active) return
      setInfo(loaded)
      if (loaded.url) {
        const dataUrl = await QRCode.toDataURL(loaded.url, { margin: 1, width: 200 })
        if (active) setQr(dataUrl)
      }
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="phone-panel" role="dialog" aria-label="Handy verbinden">
      {info?.error && <p className="error">{info.error}</p>}
      {qr && <img className="phone-qr" src={qr} alt="QR-Code der Upload-Seite" />}
      {info?.url && <code className="phone-url">{info.url}</code>}
      <p>
        Einmal mit der iPhone-Kamera scannen und die Seite in Safari über „Teilen“ &gt; „Zum
        Home-Bildschirm“ ablegen. iPhone und Mac müssen im selben WLAN sein; neue Fotos erscheinen
        sofort hier und sind gleich für dieses Angebot ausgewählt.
      </p>
      <div className="row">
        <span className="spacer" />
        <button onClick={onClose}>Schließen</button>
      </div>
    </div>
  )
}
