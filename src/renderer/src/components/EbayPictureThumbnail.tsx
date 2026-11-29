import { useEffect, useState } from 'react'
import { api } from '../api'

interface Props {
  offerId: string
  /** Index into ebayPictures(offer). */
  index: number
}

/**
 * A picture as it goes to eBay. Mount with a key that includes what is shown (picture, box,
 * turn), so a change renders a fresh preview.
 */
export function EbayPictureThumbnail({ offerId, index }: Props): React.JSX.Element {
  const [src, setSrc] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    api.getEbayPictureThumbnail(offerId, index).then((dataUrl) => {
      if (active) setSrc(dataUrl)
    })
    return () => {
      active = false
    }
  }, [offerId, index])

  if (src === undefined) return <div className="thumb thumb-loading" />
  if (src === null) return <div className="thumb thumb-missing">Keine Vorschau</div>
  return <img className="thumb thumb-whole" src={src} alt="" draggable={false} />
}
