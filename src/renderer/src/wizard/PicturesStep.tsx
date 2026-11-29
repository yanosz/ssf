import { useEffect, useMemo, useRef, useState } from 'react'
import { appendSelection } from '@shared/phoneUpload'
import {
  PICTURE_PAGE_SIZE,
  toggleSelection,
  usageByPicture,
  visiblePictures
} from '@shared/pictures'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { PhonePanel } from '../components/PhonePanel'
import { PictureGrid } from '../components/PictureGrid'
import { usePictures } from '../hooks/usePictures'

interface Props {
  offer: Offer
  otherOffers: Offer[]
  onChange: (offer: Offer) => void
}

export function PicturesStep({ offer, otherOffers, onChange }: Props): React.JSX.Element {
  const pictures = usePictures()
  const [limit, setLimit] = useState(PICTURE_PAGE_SIZE)
  const [phoneOpen, setPhoneOpen] = useState(false)

  // Pictures from the phone are selected for this offer at once, as if clicked (Id 29). The ref
  // holds the newest offer, so pictures arriving in quick succession all get appended.
  const latest = useRef(offer)
  useEffect(() => {
    latest.current = offer
  }, [offer])
  useEffect(
    () =>
      api.onPhonePictures((ids) => {
        const next = {
          ...latest.current,
          pictureIds: appendSelection(latest.current.pictureIds, ids)
        }
        latest.current = next
        onChange(next)
      }),
    [onChange]
  )
  const shown = visiblePictures(pictures, offer.pictureIds, limit)
  const usedElsewhere = useMemo(() => {
    const counts = new Map<string, number>()
    for (const [id, offers] of usageByPicture(otherOffers)) counts.set(id, offers.length)
    return counts
  }, [otherOffers])

  return (
    <section>
      <div className="row phone-anchor">
        <h2>Bilder auswählen</h2>
        <span className="spacer" />
        <button onClick={() => setPhoneOpen(!phoneOpen)}>Handy verbinden</button>
        {phoneOpen && <PhonePanel onClose={() => setPhoneOpen(false)} />}
      </div>
      <p className="muted">
        Reihenfolge = Klickreihenfolge, das erste Bild wird das Titelbild. {offer.pictureIds.length}{' '}
        ausgewählt. Wähle ruhig großzügig: Die Bilder für eBay (Titelbild, Zuschnitt, ohne Doppelte)
        stellt die KI in der Zusammenfassung daraus zusammen.
      </p>
      <PictureGrid
        pictures={shown}
        selected={offer.pictureIds}
        usedElsewhere={usedElsewhere}
        onToggle={(id) => onChange({ ...offer, pictureIds: toggleSelection(offer.pictureIds, id) })}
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
    </section>
  )
}
