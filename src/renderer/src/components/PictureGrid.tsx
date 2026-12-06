import type { Picture, Platform } from '@shared/types'
import { textsFor } from '../texts'
import { Thumbnail } from './Thumbnail'

interface Props {
  pictures: Picture[]
  /** Selected picture ids in selection order. */
  selected: string[]
  /** pictureId -> number of other offers using it. */
  usedElsewhere: Map<string, number>
  onToggle: (pictureId: string) => void
  /** The offer's place, for the language (Id 40). */
  platform: Platform
}

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
}

export function PictureGrid({
  pictures,
  selected,
  usedElsewhere,
  onToggle,
  platform
}: Props): React.JSX.Element {
  const texts = textsFor(platform)
  const t = texts.pictures
  if (pictures.length === 0) {
    return <p className="muted">{t.empty}</p>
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
            title={`${picture.fileName}\n${formatDate(picture.takenAt, texts.locale)}`}
          >
            <Thumbnail pictureId={picture.id} alt={picture.fileName} noPreview={t.noPreview} />
            {position >= 0 && <span className="badge badge-selected">{position + 1}</span>}
            {used > 0 && <span className="badge badge-used">{t.usedElsewhere}</span>}
            <span className="picture-caption">{formatDate(picture.takenAt, texts.locale)}</span>
          </li>
        )
      })}
    </ul>
  )
}
