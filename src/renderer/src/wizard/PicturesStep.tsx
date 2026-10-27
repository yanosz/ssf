import { useMemo } from 'react'
import { toggleSelection, usageByPicture } from '@shared/pictures'
import type { Offer } from '@shared/types'
import { PictureGrid } from '../components/PictureGrid'
import { usePictures } from '../hooks/usePictures'

interface Props {
  offer: Offer
  otherOffers: Offer[]
  onChange: (offer: Offer) => void
}

export function PicturesStep({ offer, otherOffers, onChange }: Props): React.JSX.Element {
  const pictures = usePictures()
  const usedElsewhere = useMemo(() => {
    const counts = new Map<string, number>()
    for (const [id, offers] of usageByPicture(otherOffers)) counts.set(id, offers.length)
    return counts
  }, [otherOffers])

  return (
    <section>
      <h2>Bilder auswählen</h2>
      <p className="muted">
        Reihenfolge = Klickreihenfolge, das erste Bild wird das Titelbild. {offer.pictureIds.length}{' '}
        ausgewählt.
      </p>
      <PictureGrid
        pictures={pictures}
        selected={offer.pictureIds}
        usedElsewhere={usedElsewhere}
        onToggle={(id) => onChange({ ...offer, pictureIds: toggleSelection(offer.pictureIds, id) })}
      />
    </section>
  )
}
