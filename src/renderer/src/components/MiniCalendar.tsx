import { useState } from 'react'
import { addDays, isoDate, parseIsoDate } from '@shared/shipping/handling'

interface Props {
  /** Selected ISO date or null. */
  value: string | null
  /** ISO dates to mark, e.g. the expected auction end. */
  marks: Record<string, string>
  onChange: (iso: string) => void
  /** No day can be clicked, e.g. while something that depends on the day is running. */
  disabled?: boolean
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** A small month calendar: click a day. Mondays first, today and marks highlighted. */
export function MiniCalendar({ value, marks, onChange, disabled }: Props): React.JSX.Element {
  const today = new Date()
  const initial = value ? parseIsoDate(value) : today
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1))

  const firstWeekday = (month.getDay() + 6) % 7 // Monday = 0
  const gridStart = addDays(month, -firstWeekday)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const todayIso = isoDate(today)
  const title = month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })

  return (
    <div className="mini-calendar">
      <div className="row">
        <button
          className="link"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          ‹
        </button>
        <span className="spacer title">{title}</span>
        <button
          className="link"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          ›
        </button>
      </div>
      <div className="grid">
        {WEEKDAYS.map((d) => (
          <span key={d} className="weekday">
            {d}
          </span>
        ))}
        {cells.map((day) => {
          const iso = isoDate(day)
          const classes = ['day']
          if (day.getMonth() !== month.getMonth()) classes.push('other-month')
          if (iso === todayIso) classes.push('today')
          if (iso === value) classes.push('selected')
          if (marks[iso]) classes.push('marked')
          if (day.getDay() === 0 || day.getDay() === 6) classes.push('weekend')
          const past = iso < todayIso
          return (
            <button
              key={iso}
              className={classes.join(' ')}
              disabled={past || disabled}
              title={marks[iso] ?? ''}
              onClick={() => onChange(iso)}
            >
              {day.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}
