import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { PhoneUploadInfo, Platform } from '@shared/types'
import { langOf } from '@shared/lang'
import { api } from '../api'
import { textsFor } from '../texts'

interface Props {
  onClose: () => void
  /** The offer's place, for the language (Id 40). */
  platform: Platform
}

/**
 * "Handy verbinden" (Id 29): QR code and URL of the upload page. A small floating panel, so the
 * Bilder page keeps fitting the window (Id 28).
 */
export function PhonePanel({ onClose, platform }: Props): React.JSX.Element {
  const texts = textsFor(platform)
  const [info, setInfo] = useState<PhoneUploadInfo | null>(null)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.phoneUploadInfo(langOf(platform)).then(async (loaded) => {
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
  }, [platform])

  return (
    <div className="phone-panel" role="dialog" aria-label={texts.pictures.connectPhone}>
      {info?.error && <p className="error">{info.error}</p>}
      {qr && <img className="phone-qr" src={qr} alt={texts.phone.qrAlt} />}
      {info?.url && <code className="phone-url">{info.url}</code>}
      <p>{texts.phone.help}</p>
      <div className="row">
        <span className="spacer" />
        <button onClick={onClose}>{texts.wizard.close}</button>
      </div>
    </div>
  )
}
