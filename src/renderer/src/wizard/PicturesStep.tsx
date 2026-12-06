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
import { textsFor } from '../texts'

interface Props {
  offer: Offer
  otherOffers: Offer[]
  onChange: (offer: Offer) => void
}

export function PicturesStep({ offer, otherOffers, onChange }: Props): React.JSX.Element {
  const pictures = usePictures()
  const [limit, setLimit] = useState(PICTURE_PAGE_SIZE)
  const [phoneOpen, setPhoneOpen] = useState(false)
  // German, Norwegian for finn.no (Id 40)
  const t = textsFor(offer.platform).pictures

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
        <h2>{t.heading}</h2>
        <span className="spacer" />
        <button onClick={() => setPhoneOpen(!phoneOpen)}>{t.connectPhone}</button>
        {phoneOpen && <PhonePanel platform={offer.platform} onClose={() => setPhoneOpen(false)} />}
      </div>
      <p className="muted">{t.hint(offer.pictureIds.length)}</p>
      <PictureGrid
        pictures={shown}
        selected={offer.pictureIds}
        usedElsewhere={usedElsewhere}
        platform={offer.platform}
        onToggle={(id) => onChange({ ...offer, pictureIds: toggleSelection(offer.pictureIds, id) })}
      />
      {shown.length < pictures.length && (
        <p>
          <button onClick={() => setLimit(limit + PICTURE_PAGE_SIZE)}>{t.older}</button>{' '}
          <span className="muted">{t.shownOf(shown.length, pictures.length)}</span>
        </p>
      )}
    </section>
  )
}
