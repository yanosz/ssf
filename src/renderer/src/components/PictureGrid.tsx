import type { Picture, PictureVariant } from '@shared/types'
import { Thumbnail } from './Thumbnail'

interface Props {
  pictures: Picture[]
  /** Selected picture ids in selection order. */
  selected: string[]
  /** pictureId -> number of other offers using it. */
  usedElsewhere: Map<string, number>
  /** My "Optimieren" choice and the AI hints per selected picture. */
  variants: Record<string, PictureVariant>
  onToggle: (pictureId: string) => void
  onToggleOptimize: (pictureId: string) => void
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
}

export function PictureGrid({
  pictures,
  selected,
  usedElsewhere,
  variants,
  onToggle,
  onToggleOptimize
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
        const variant = variants[picture.id]
        const duplicateOf = variant?.duplicateOf ? selected.indexOf(variant.duplicateOf) : -1
        // the AI deselected it because a selected picture shows the same (Id 24)
        const leftOut = position < 0 && duplicateOf >= 0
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
            {position >= 0 && duplicateOf >= 0 && (
              <span
                className="badge badge-duplicate"
                title="Zeigt laut KI dasselbe wie das andere Bild"
              >
                wie Bild {duplicateOf + 1}
              </span>
            )}
            {leftOut && (
              <span
                className="badge badge-duplicate"
                title="Von der KI abgewählt, weil es fast dasselbe zeigt. Anklicken, um es trotzdem zu verwenden."
              >
                abgewählt: wie Bild {duplicateOf + 1}
              </span>
            )}
            <span className="picture-caption">{formatDate(picture.takenAt)}</span>
            {position >= 0 && (
              <button
                className={`optimize${variant?.enabled ? ' on' : ''}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleOptimize(picture.id)
                }}
              >
                {variant?.enabled ? 'Optimiert ✓' : 'Optimieren'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
