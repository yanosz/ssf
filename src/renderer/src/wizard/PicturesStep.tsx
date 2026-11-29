import { useEffect, useMemo, useRef, useState } from 'react'
import { toggleOptimize } from '@shared/ai/draft'
import { appendSelection } from '@shared/phoneUpload'
import {
  PICTURE_PAGE_SIZE,
  toggleSelection,
  usageByPicture,
  visiblePictures
} from '@shared/pictures'
import { ebayPictures, type EbayPicture } from '@shared/pictureVariant'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { PhonePanel } from '../components/PhonePanel'
import { PictureGrid } from '../components/PictureGrid'
import { EbayPictureThumbnail } from '../components/EbayPictureThumbnail'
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
  const forEbay = ebayPictures(offer)
  const anyOptimized = forEbay.some((spec) => spec.optimized)
  const removeDetail = (spec: EbayPicture): void =>
    onChange({
      ...offer,
      pictureDetails: (offer.pictureDetails ?? []).filter(
        (d) =>
          !(
            d.pictureId === spec.pictureId &&
            d.label === spec.detail &&
            JSON.stringify(d.crop) === JSON.stringify(spec.crop)
          )
      )
    })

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
        ausgewählt. Im Schritt Artikel macht die KI daraus die Bilder für eBay: aufrecht gedreht,
        auf den Artikel zugeschnitten, fast gleiche Bilder abgewählt, dazu Detailausschnitte. Pro
        Bild abschaltbar („Optimiert ✓“).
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
      {anyOptimized && (
        <>
          <h2>So gehen die Bilder zu eBay</h2>
          <ul className="ebay-pictures">
            {forEbay.map((spec, index) => (
              <li key={JSON.stringify(spec)}>
                <EbayPictureThumbnail offerId={offer.id} index={index} />
                <span className="badge badge-selected">{index + 1}</span>
                {spec.detail !== null && (
                  <>
                    <span className="picture-caption">{spec.detail}</span>
                    <button
                      className="remove"
                      title="Diesen Detailausschnitt nicht verwenden"
                      onClick={() => removeDetail(spec)}
                    >
                      Entfernen
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
