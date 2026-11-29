import type { Picture } from '@shared/types'
import { Thumbnail } from './Thumbnail'

interface Props {
  pictures: Picture[]
  /** Selected picture ids in selection order. */
  selected: string[]
  /** pictureId -> number of other offers using it. */
  usedElsewhere: Map<string, number>
  onToggle: (pictureId: string) => void
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
}

export function PictureGrid({
  pictures,
  selected,
  usedElsewhere,
  onToggle
}: Props): React.JSX.Element {
  if (pictures.length === 0) {
    return (
      <p className="muted">
        Noch keine Bilder. Über „Handy verbinden“ schickst du Fotos direkt vom iPhone; alternativ
        legst du unter „Einstellungen“ einen Bilderordner fest. Neue Bilder erscheinen hier
        automatisch.
      </p>
    )
  }
  return (
    <ul className="picture-grid">
      {pictures.map((picture) => {
        const position = selected.indexOf(picture.id)
        const used = usedElsewhere.get(picture.id) ?? 0
        return (
          <li
            key={picture.id}
            className={`picture-cell${position >= 0 ? ' selected' : ''}${used > 0 ? ' used' : ''}`}
            onClick={() => onToggle(picture.id)}
            title={`${picture.fileName}\n${formatDate(picture.takenAt)}`}
          >
            <Thumbnail pictureId={picture.id} alt={picture.fileName} />
            {position >= 0 && <span className="badge badge-selected">{position + 1}</span>}
            {used > 0 && <span className="badge badge-used">verwendet</span>}
            <span className="picture-caption">{formatDate(picture.takenAt)}</span>
          </li>
        )
      })}
    </ul>
  )
}
