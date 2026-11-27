import { useMemo, useState } from 'react'
import { toggleOptimize } from '@shared/ai/draft'
import {
  PICTURE_PAGE_SIZE,
  toggleSelection,
  usageByPicture,
  visiblePictures
} from '@shared/pictures'
import type { Offer } from '@shared/types'
import { PictureGrid } from '../components/PictureGrid'
import { VariantThumbnail } from '../components/VariantThumbnail'
import { usePictures } from '../hooks/usePictures'

interface Props {
  offer: Offer
  otherOffers: Offer[]
  onChange: (offer: Offer) => void
}

export function PicturesStep({ offer, otherOffers, onChange }: Props): React.JSX.Element {
  const pictures = usePictures()
  const [limit, setLimit] = useState(PICTURE_PAGE_SIZE)
  const shown = visiblePictures(pictures, offer.pictureIds, limit)
  const usedElsewhere = useMemo(() => {
    const counts = new Map<string, number>()
    for (const [id, offers] of usageByPicture(otherOffers)) counts.set(id, offers.length)
    return counts
  }, [otherOffers])
  const optimized = offer.pictureIds.filter((id) => offer.pictureVariants[id]?.enabled)
  const hasHints = offer.pictureIds.some((id) => offer.pictureVariants[id]?.crop)

  return (
    <section>
      <h2>Bilder auswählen</h2>
      <p className="muted">
        Reihenfolge = Klickreihenfolge, das erste Bild wird das Titelbild. {offer.pictureIds.length}{' '}
        ausgewählt. „Optimieren“ schneidet ein Bild für eBay auf den Artikel zu (quadratisch
        {hasHints
          ? ', Ausschnitt von der KI'
          : '; den Ausschnitt schlägt die KI im Schritt Artikel vor'}
        ).
      </p>
      <PictureGrid
        pictures={shown}
        selected={offer.pictureIds}
        usedElsewhere={usedElsewhere}
        variants={offer.pictureVariants}
        onToggle={(id) => onChange({ ...offer, pictureIds: toggleSelection(offer.pictureIds, id) })}
        onToggleOptimize={(id) => onChange(toggleOptimize(offer, id))}
      />
      {shown.length < pictures.length && (
        <p>
          <button onClick={() => setLimit(limit + PICTURE_PAGE_SIZE)}>
            Ältere Bilder anzeigen
          </button>{' '}
          <span className="muted">
            {shown.length} von {pictures.length} Bildern
          </span>
        </p>
      )}
      {optimized.length > 0 && (
        <>
          <h2>Für eBay optimiert</h2>
          <ul className="picture-grid">
            {optimized.map((id) => (
              <li key={id} className="picture-cell selected">
                <VariantThumbnail
                  key={JSON.stringify(offer.pictureVariants[id]?.crop ?? null)}
                  offerId={offer.id}
                  pictureId={id}
                />
                <span className="badge badge-selected">{offer.pictureIds.indexOf(id) + 1}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
