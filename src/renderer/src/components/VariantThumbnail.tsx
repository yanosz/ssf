import { useEffect, useState } from 'react'
import { api } from '../api'

interface Props {
  offerId: string
  pictureId: string
}

/** Mount with a key that includes the crop, so a new crop renders a fresh preview. */
export function VariantThumbnail({ offerId, pictureId }: Props): React.JSX.Element {
  const [src, setSrc] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    api.getVariantThumbnail(offerId, pictureId).then((dataUrl) => {
      if (active) setSrc(dataUrl)
    })
    return () => {
      active = false
    }
  }, [offerId, pictureId])

  if (src === undefined) return <div className="thumb thumb-loading" />
  if (src === null) return <div className="thumb thumb-missing">Keine Vorschau</div>
  return <img className="thumb" src={src} alt="" draggable={false} />
}
