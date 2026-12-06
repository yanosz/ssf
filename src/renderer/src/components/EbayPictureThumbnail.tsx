import { useEffect, useState } from 'react'
import type { EbayPicture } from '@shared/pictureVariant'
import { api } from '../api'

interface Props {
  spec: EbayPicture
  /** "Keine Vorschau" in the offer's language. */
  noPreview: string
}

/** A picture exactly as it goes to eBay: cut, corrected and turned as the spec says. */
export function EbayPictureThumbnail({ spec, noPreview }: Props): React.JSX.Element {
  const [src, setSrc] = useState<string | null | undefined>(undefined)
  const key = JSON.stringify(spec)
  useEffect(() => {
    let active = true
    api.getEbayPictureThumbnail(JSON.parse(key) as EbayPicture).then((dataUrl) => {
      if (active) setSrc(dataUrl)
    })
    return () => {
      active = false
    }
  }, [key])

  if (src === undefined) return <div className="thumb thumb-loading" />
  if (src === null) return <div className="thumb thumb-missing">{noPreview}</div>
  return <img className="thumb thumb-whole" src={src} alt="" draggable={false} />
}
