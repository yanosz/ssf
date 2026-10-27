import { useEffect, useState } from 'react'
import { api } from '../api'

interface Props {
  pictureId: string
  alt: string
}

export function Thumbnail({ pictureId, alt }: Props): React.JSX.Element {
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
  if (src === null) return <div className="thumb thumb-missing">Keine Vorschau</div>
  return <img className="thumb" src={src} alt={alt} draggable={false} />
}
