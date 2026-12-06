import { useEffect, useState } from 'react'
import { api } from '../api'

interface Props {
  pictureId: string
  alt: string
  /** "Keine Vorschau" in the offer's language. */
  noPreview: string
}

export function Thumbnail({ pictureId, alt, noPreview }: Props): React.JSX.Element {
  const [src, setSrc] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    api.getThumbnail(pictureId).then((dataUrl) => {
      if (active) setSrc(dataUrl)
    })
    return () => {
      active = false
    }
  }, [pictureId])

  if (src === undefined) return <div className="thumb thumb-loading" />
  if (src === null) return <div className="thumb thumb-missing">{noPreview}</div>
  return <img className="thumb" src={src} alt={alt} draggable={false} />
}
