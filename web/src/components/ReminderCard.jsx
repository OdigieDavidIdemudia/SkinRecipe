import { useState } from 'react'
import { APP_URL, downloadCalendar, lagosTime } from '../lib/calendar.js'

function stepsText(steps = []) {
  return steps
    .map((step) => `${step.step}. ${step.label}: ${step.product}`)
    .join('\n')
}

function tomorrow() {
  const day = new Date()
  day.setDate(day.getDate() + 1)
  return day
}

export default function ReminderCard({ plan, timeline }) {
  const [added, setAdded] = useState('')

  function addRoutine() {
    const day = tomorrow()
    downloadCalendar('skinrecipe-routine.ics', [
      {
        tag: 'am',
        title: 'SkinRecipe: morning routine',
        description: `${stepsText(plan?.am)}\n\nOpen your recipe: ${APP_URL}/recipes`,
        start: lagosTime(day, 7, 30),
        daily: true,
      },
      {
        tag: 'pm',
        title: 'SkinRecipe: night routine',
        description: `${stepsText(plan?.pm)}\n\nOpen your recipe: ${APP_URL}/recipes`,
        start: lagosTime(day, 21, 30),
        daily: true,
      },
    ])
    setAdded('routine')
  }

  function addCheckIns() {
    const days = (timeline?.milestones || [])
      .map((item) => Number(item.day))
      .filter((day) => Number.isFinite(day) && day > 0)
    const checkIns = days.length ? days : [21, 42, 84]
    downloadCalendar(
      'skinrecipe-check-ins.ics',
      checkIns.map((offset) => {
        const day = new Date()
        day.setDate(day.getDate() + offset)
        return {
          tag: `check-${offset}`,
          title: `SkinRecipe: day ${offset} check-in scan`,
          description: `Take a new scan in the same light as your first one and compare.\n\n${APP_URL}/scan`,
          url: `${APP_URL}/scan`,
          start: lagosTime(day, 10, 0),
          minutes: 15,
        }
      }),
    )
    setAdded('checkins')
  }

  return (
    <section className="recipe-panel reminder-card" aria-labelledby="reminder-title">
      <div className="recipe-panel-head">
        <h2 id="reminder-title">Remind me</h2>
        <span>Adds to your phone calendar</span>
      </div>
      <p>
        Routines work when you keep doing them. Add reminders, and do a quick
        check-in scan to see what changed.
      </p>
      <div className="reminder-actions">
        <button type="button" className="button button--secondary" onClick={addRoutine}>
          Morning 7:30 and night 9:30
        </button>
        <button type="button" className="button button--secondary" onClick={addCheckIns}>
          Check-in scan reminders
        </button>
      </div>
      {added && (
        <p className="form-hint" role="status">
          A calendar file was downloaded. Open it and tap “Add” to save the
          reminders. You can change the times in your calendar.
        </p>
      )}
    </section>
  )
}
