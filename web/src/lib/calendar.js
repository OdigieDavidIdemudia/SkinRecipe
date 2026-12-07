// Build RFC 5545 .ics files in the browser.
// Nigeria is UTC+1 all year (no daylight saving), so Lagos times are written
// as UTC, which every calendar app reads the same way.

const APP_URL = 'https://skinrecipe-fy.web.app'

function escapeText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

// Lines longer than 75 octets must be folded (continuation starts with a space).
function fold(line) {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const parts = []
  let current = ''
  for (const char of line) {
    const next = current + char
    if (new TextEncoder().encode(next).length > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = char
    } else {
      current = next
    }
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function stamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

// A Date at the given Lagos wall-clock time on `day`.
export function lagosTime(day, hour, minute = 0) {
  const date = new Date(
    Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), hour - 1, minute),
  )
  return date
}

function uid(tag) {
  const random =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `${tag}-${random}@skinrecipe`
}

export function buildCalendar(events) {
  const now = stamp(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkinRecipe//Routine reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]
  for (const event of events) {
    const end = new Date(event.start.getTime() + (event.minutes || 10) * 60000)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid(event.tag || 'event')}`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      `URL:${event.url || APP_URL}`,
    )
    if (event.daily) lines.push('RRULE:FREQ=DAILY')
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(event.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadCalendar(filename, events) {
  const blob = new Blob([buildCalendar(events)], {
    type: 'text/calendar;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export { APP_URL }
