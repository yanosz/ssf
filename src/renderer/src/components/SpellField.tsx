import { useEffect, useRef, useState } from 'react'
import { applyReplacement, type SpellMatch } from '@shared/spellcheck'
import { api } from '../api'

interface Props {
  value: string
  onChange: (value: string) => void
  rows?: number
  /** Single line: Enter is swallowed, newlines stripped. */
  singleLine?: boolean
  placeholder?: string
  maxLength?: number
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** The text with <mark> around each finding, for the highlight layer behind the textarea. */
function highlighted(text: string, matches: SpellMatch[]): string {
  let html = ''
  let pos = 0
  for (const [i, m] of matches.entries()) {
    html += escapeHtml(text.slice(pos, m.offset))
    html += `<mark data-i="${i}">${escapeHtml(text.slice(m.offset, m.offset + m.length))}</mark>`
    pos = m.offset + m.length
  }
  return html + escapeHtml(text.slice(pos)) + '\n'
}

/**
 * A text field with LanguageTool spellcheck (Id 27) the way the LanguageTool extension does it:
 * findings are underlined inside the field, a click on one opens a bubble with the message and
 * the suggestions. Implemented as a highlight layer behind a transparent textarea.
 */
export function SpellField({
  value,
  onChange,
  rows = 3,
  singleLine = false,
  placeholder,
  maxLength
}: Props): React.JSX.Element {
  const [matches, setMatches] = useState<SpellMatch[]>([])
  const [open, setOpen] = useState<{ index: number; top: number; left: number } | null>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      api
        .spellcheck(value)
        .then((found) => {
          if (!active) return
          setMatches(found)
          setOpen(null)
        })
        .catch(() => active && setMatches([]))
    }, 800)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [value])

  const syncScroll = (): void => {
    if (backdrop.current && area.current) {
      backdrop.current.scrollTop = area.current.scrollTop
      backdrop.current.scrollLeft = area.current.scrollLeft
    }
  }

  // Caret inside a finding (after a click or cursor move) opens its bubble.
  const inspectCaret = (): void => {
    const pos = area.current?.selectionStart ?? -1
    const index = matches.findIndex((m) => pos >= m.offset && pos <= m.offset + m.length)
    if (index < 0) {
      setOpen(null)
      return
    }
    const mark = backdrop.current?.querySelector<HTMLElement>(`mark[data-i="${index}"]`)
    if (!mark || !backdrop.current) return
    setOpen({
      index,
      top: mark.offsetTop + mark.offsetHeight - backdrop.current.scrollTop,
      left: Math.min(mark.offsetLeft, backdrop.current.clientWidth - 260)
    })
  }

  const current = open ? matches[open.index] : null

  return (
    <div className={`spell-field${singleLine ? ' single' : ''}`}>
      <div
        ref={backdrop}
        className="spell-backdrop"
        aria-hidden
        dangerouslySetInnerHTML={{ __html: highlighted(value, matches) }}
      />
      <textarea
        ref={area}
        rows={singleLine ? 1 : rows}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        spellCheck={false}
        onChange={(e) => onChange(singleLine ? e.target.value.replace(/\n/g, '') : e.target.value)}
        onKeyDown={(e) => singleLine && e.key === 'Enter' && e.preventDefault()}
        onScroll={syncScroll}
        onClick={inspectCaret}
        onKeyUp={(e) => (e.key.startsWith('Arrow') || e.key === 'Escape') && inspectCaret()}
        onBlur={() => setTimeout(() => setOpen(null), 150)}
      />
      {current && open && (
        <div className="spell-bubble" style={{ top: open.top, left: open.left }}>
          <div className="muted">{current.message}</div>
          <div className="row">
            {current.replacements.map((r) => (
              <button
                key={r}
                className="primary"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(applyReplacement(value, current, r))
                  setOpen(null)
                }}
              >
                {r}
              </button>
            ))}
            <button
              className="link"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setMatches(matches.filter((_, i) => i !== open.index))
                setOpen(null)
              }}
            >
              Ignorieren
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
