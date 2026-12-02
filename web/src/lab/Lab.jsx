import { useEffect, useRef, useState } from 'react'
import {
  analyzePose,
  analyzeScan,
  fuseScans,
  previewBudget,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import {
  AlertIcon,
  CameraIcon,
  CheckIcon,
  ReplayIcon,
  UploadIcon,
} from '../components/Icons.jsx'

const HISTORY_KEY = 'skinrecipe-lab-history'
const RECIPE_TESTS_KEY = 'skinrecipe-lab-recipe-tests'
const CONSENT_KEY = 'skinrecipe-lab-consent'
const MAX_HISTORY = 30
const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

const STAGES = [
  'Decoding the photo',
  'Finding the face',
  'Checking light, glare and sharpness',
  'Mapping the five zones',
  'Scoring texture, pores, shine and pigment',
]

const POSES = [
  {
    key: 'front',
    short: 'Front',
    label: 'Look straight',
    hint: 'Eyes on the camera, face inside the oval',
    countdown: 3,
  },
  {
    key: 'left',
    short: 'Turn left',
    label: 'Turn your head left',
    hint: 'About 30°, keep both eyes in view',
    countdown: 4,
  },
  {
    key: 'right',
    short: 'Turn right',
    label: 'Turn your head right',
    hint: 'About 30°, keep both eyes in view',
    countdown: 4,
  },
]

const POSE_SHORT = Object.fromEntries(
  POSES.map((pose) => [pose.key, pose.short]),
)

const RECIPE_CONCERNS = [
  { key: 'acne', label: 'Breakouts' },
  { key: 'hyperpigmentation', label: 'Dark spots' },
  { key: 'dullness', label: 'Dullness' },
  { key: 'anti_aging', label: 'Fine lines' },
  { key: 'barrier_repair', label: 'Barrier support' },
]

const SKIN_TYPES = [
  { value: '', label: 'Not stated' },
  { value: 'oily', label: 'Oily' },
  { value: 'dry', label: 'Dry' },
  { value: 'combination', label: 'Combination' },
  { value: 'normal', label: 'Normal' },
  { value: 'sensitive', label: 'Sensitive' },
]

const POSE_TARGETS = {
  front: { min: -10, max: 10 },
  left: { min: -34, max: -16 },
  right: { min: 16, max: 34 },
}

function poseFeedback(key, yaw) {
  const target = POSE_TARGETS[key] || POSE_TARGETS.front

  if (yaw >= target.min && yaw <= target.max) {
    return { ready: true, message: "Hold — that's the angle" }
  }

  if (key === 'left') {
    return {
      ready: false,
      message:
        yaw > target.max
          ? 'Turn more left'
          : 'Ease back to the right',
    }
  }
  if (key === 'right') {
    return {
      ready: false,
      message:
        yaw < target.min
          ? 'Turn more right'
          : 'Ease back to the left',
    }
  }

  return {
    ready: false,
    message:
      yaw < target.min ? 'Turn slightly right' : 'Turn slightly left',
  }
}

const PORE_WORDS = { low: 'Low', moderate: 'Moderate', high: 'High' }
const PIGMENT_WORDS = {
  none: 'None',
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
}
const ZONE_LABELS = {
  forehead: 'forehead',
  left_cheek: 'left cheek',
  right_cheek: 'right cheek',
  nose: 'nose',
  chin: 'chin',
}

const FIXES = {
  no_face: [
    'Face the camera straight on with the whole face inside the oval.',
    'Move hair, hands or a phone out of the way.',
    'Add light from the front; backlight hides the face.',
  ],
  face_too_small: [
    'Move closer until the face fills most of the oval.',
    'Use the rear camera or a tighter crop for uploads.',
  ],
  face_not_clear: [
    'Hold still and clean the lens.',
    'Use brighter, even daylight.',
    'Avoid filters, blur and heavy motion.',
  ],
  lighting: [
    'Face a window or a soft light; avoid a lamp behind you.',
    'Step out of strong glare and hard shadows.',
    'Keep the whole face evenly lit, then scan again.',
  ],
  unsupported_type: ['Use a JPEG, PNG or WEBP photo.'],
  too_large: ['Use a photo under 8 MB.'],
  empty_image: ['The file was empty. Take a new photo.'],
  unreadable_image: ['The file could not be read. Try exporting it again.'],
}

function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : []
  } catch {
    return []
  }
}

function loadRecipeTests() {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(RECIPE_TESTS_KEY) || '[]',
    )
    return Array.isArray(parsed) ? parsed.slice(0, 20) : []
  } catch {
    return []
  }
}

function persistRecipeTests(entries) {
  try {
    localStorage.setItem(RECIPE_TESTS_KEY, JSON.stringify(entries))
  } catch {
    // A full or blocked storage should not stop the lab.
  }
}

function loadConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'yes'
  } catch {
    return false
  }
}

function persist(entries) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries))
  } catch {
    // A full or blocked storage should not stop a scan.
  }
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatDay(iso) {
  try {
    return new Date(iso).toLocaleDateString([], {
      day: '2-digit',
      month: 'short',
    })
  } catch {
    return ''
  }
}

function textureWord(score) {
  if (score >= 70) return 'Relatively smooth'
  if (score >= 55) return 'Slightly uneven'
  return 'Uneven'
}

function shineWord(tZone, uZone) {
  const delta = Math.round((tZone - uZone) * 100)
  if (Math.abs(delta) <= 4) return 'Even shine across the T-zone and cheeks'
  if (delta > 0) return `T-zone is ${delta} points shinier than the cheek zone`
  return `Cheek zone is ${Math.abs(delta)} points shinier than the T-zone`
}

function pigmentText(flags) {
  if (!flags || flags.severity === 'none' || !flags.detected) {
    return 'No pigment flags'
  }
  const affected = (flags.affected_zones || [])
    .map((zone) => ZONE_LABELS[zone] || zone)
    .join(', ')
  const word = PIGMENT_WORDS[flags.severity] || flags.severity
  if (flags.pigment_assessed === false) {
    return `Pigmentation not assessed in this light (raw severity ${word.toLowerCase()})`
  }
  if (flags.pigment_side_reliable === false) {
    return `${word} pigment, side uncertain in this light`
  }
  return affected ? `${word} pigment on the ${affected}` : `${word} pigment`
}

function thumbFromSource(source, max = 360) {
  const scale = Math.min(1, max / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return ''
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.72)
}

function fullFromSource(source, max = 1280) {
  const scale = Math.min(1, max / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return ''
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

function pass(ok) {
  return ok ? 'Pass' : 'Fail'
}

function LightingRow({ label, value, limit, ok, warn, hint }) {
  const state = warn ? 'Warn' : pass(ok)
  return (
    <div className={`lab-row ${warn ? 'is-warn' : ok ? 'is-pass' : 'is-fail'}`}>
      <span className="lab-row-label">{label}</span>
      <span className="lab-row-value">{value}</span>
      <span className="lab-row-limit">{hint || limit}</span>
      <span className="lab-row-state">
        {ok && !warn ? <CheckIcon /> : <AlertIcon />}
        {state}
      </span>
    </div>
  )
}

const REGION_KEYS = [
  'forehead',
  'left_cheek',
  'right_cheek',
  'nose',
  'chin',
]

const REGION_LABELS = {
  forehead: 'Forehead',
  left_cheek: 'Left cheek',
  right_cheek: 'Right cheek',
  nose: 'Nose',
  chin: 'Chin',
}

function RegionTable({ metrics }) {
  if (!metrics) return null
  const pigment = metrics.pigment || {}
  const leftPigment = pigment.left_cheek ?? 0
  const rightPigment = pigment.right_cheek ?? 0
  const pigmentDelta = Math.abs(leftPigment - rightPigment)

  const rows = [
    ['Shine', metrics.shine],
    ['Texture roughness', metrics.texture],
    ['Pores', metrics.pores],
    ['Pigment', metrics.pigment],
    ['Blemish', metrics.blemish],
    ['Redness', metrics.redness],
  ]

  return (
    <div className="lab-region">
      <h3>Per-zone map</h3>
      <p className="lab-muted">
        Raw 0-1 values per zone. This is the diagnostic layer behind the score.
      </p>
      <div className="lab-region-scroll">
        <table className="lab-region-table">
          <thead>
            <tr>
              <th scope="col">Map</th>
              {REGION_KEYS.map((zone) => (
                <th scope="col" key={zone}>
                  {REGION_LABELS[zone]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, values]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {REGION_KEYS.map((zone) => (
                  <td key={zone}>
                    {(values?.[zone] ?? 0).toFixed(2)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lab-muted">
        Cheek pigment difference {pigmentDelta.toFixed(2)}
        {pigmentDelta < 0.03
          ? ' - small enough to be lighting noise.'
          : leftPigment > rightPigment
            ? ' - left cheek is higher.'
            : ' - right cheek is higher.'}
      </p>
    </div>
  )
}

function RepeatCheck({ entry, previous }) {
  if (!entry?.ok || !previous?.ok) return null
  const a = entry.result
  const b = previous.result
  const tDelta = a.texture_score - b.texture_score
  const aT = a.oiliness_zones?.t_zone_shine_index ?? 0
  const bT = b.oiliness_zones?.t_zone_shine_index ?? 0
  const aU = a.oiliness_zones?.u_zone_shine_index ?? 0
  const bU = b.oiliness_zones?.u_zone_shine_index ?? 0
  const zonesA = (a.hyperpigmentation_flags?.affected_zones || []).map(
    (zone) => REGION_LABELS[zone] || zone,
  )
  const zonesB = (b.hyperpigmentation_flags?.affected_zones || []).map(
    (zone) => REGION_LABELS[zone] || zone,
  )
  const sameZones = zonesA.join('|') === zonesB.join('|')
  const faceDelta = ((a.face_ratio ?? 0) - (b.face_ratio ?? 0)) * 100

  return (
    <div className="lab-repeat">
      <h3>Repeat check</h3>
      <p className="lab-muted">
        Compared with the previous scored scan at {formatTime(previous.at)}.
      </p>
      <dl>
        <div>
          <dt>Texture</dt>
          <dd>
            {a.texture_score} vs {b.texture_score} (
            {tDelta >= 0 ? '+' : ''}
            {tDelta})
          </dd>
        </div>
        <div>
          <dt>T-zone shine</dt>
          <dd>{(aT - bT >= 0 ? '+' : '') + (aT - bT).toFixed(3)}</dd>
        </div>
        <div>
          <dt>U-zone shine</dt>
          <dd>{(aU - bU >= 0 ? '+' : '') + (aU - bU).toFixed(3)}</dd>
        </div>
        <div>
          <dt>Pigment zones</dt>
          <dd>
            {zonesB.length ? zonesB.join(', ') : 'none'} →{' '}
            {zonesA.length ? zonesA.join(', ') : 'none'}
          </dd>
        </div>
        <div>
          <dt>Face ratio</dt>
          <dd>
            {faceDelta >= 0 ? '+' : ''}
            {faceDelta.toFixed(1)} points
          </dd>
        </div>
      </dl>
      {!sameZones && (
        <p className="lab-repeat-warn">
          The flagged pigment side changed between scans. If the pose and light
          were the same, treat the side as low confidence; a side shadow can
          read as pigment.
        </p>
      )}
    </div>
  )
}

function Metrics({ result }) {
  const tZone = result.oiliness_zones?.t_zone_shine_index ?? 0
  const uZone = result.oiliness_zones?.u_zone_shine_index ?? 0
  const faceRatio = result.face_ratio ?? 0

  return (
    <>
      <div className="lab-metrics">
        <div className="lab-metric">
          <span className="lab-metric-label">Texture</span>
          <strong className="lab-metric-value">
            {result.texture_score}
            <span>/100</span>
          </strong>
          <span className="lab-metric-note">
            {textureWord(result.texture_score)} · higher is smoother
          </span>
        </div>
        <div className="lab-metric">
          <span className="lab-metric-label">Pores</span>
          <strong className="lab-metric-value lab-metric-value--word">
            {PORE_WORDS[result.pore_visibility] || result.pore_visibility}
          </strong>
          <span className="lab-metric-note">{result.pore_visibility}</span>
        </div>
        <div className="lab-metric">
          <span className="lab-metric-label">T-zone shine</span>
          <strong className="lab-metric-value">
            {Math.round(tZone * 100)}
            <span>/100</span>
          </strong>
          <span className="lab-metric-note">Forehead, nose, chin</span>
        </div>
        <div className="lab-metric">
          <span className="lab-metric-label">U-zone shine</span>
          <strong className="lab-metric-value">
            {Math.round(uZone * 100)}
            <span>/100</span>
          </strong>
          <span className="lab-metric-note">Both cheeks</span>
        </div>
        <div className="lab-metric">
          <span className="lab-metric-label">Pigmentation</span>
          <strong className="lab-metric-value lab-metric-value--word">
            {result.hyperpigmentation_flags?.pigment_assessed === false
              ? 'Not assessed'
              : PIGMENT_WORDS[result.hyperpigmentation_flags?.severity] ||
                'None'}
          </strong>
          <span className="lab-metric-note">
            {result.hyperpigmentation_flags?.pigment_assessed === false
              ? `Raw ${
                  (
                    PIGMENT_WORDS[
                      result.hyperpigmentation_flags?.severity
                    ] || 'none'
                  ).toLowerCase()
                }; uneven light`
              : result.hyperpigmentation_flags?.affected_zones?.length
                ? result.hyperpigmentation_flags.affected_zones
                    .map((zone) => ZONE_LABELS[zone] || zone)
                    .join(', ')
                : 'No zones flagged'}
          </span>
        </div>
        <div className="lab-metric">
          <span className="lab-metric-label">
            {result.face_span != null ? 'Face span' : 'Face area'}
          </span>
          <strong className="lab-metric-value">
            {Math.round(
              (result.face_span ?? result.face_ratio ?? 0) * 100,
            )}
            <span>%</span>
          </strong>
          <span className="lab-metric-note">
            {result.face_span != null
              ? 'Practical target 22-55%'
              : 'Legacy area measure'}
          </span>
        </div>
      </div>

      <div className="lab-observations">
        <h3>What the engine is seeing</h3>
        <ul>
          <li>{shineWord(tZone, uZone)}.</li>
          <li>{pigmentText(result.hyperpigmentation_flags)}.</li>
          <li>
            Texture scored {result.texture_score}/100, read as{' '}
            {textureWord(result.texture_score).toLowerCase()}.
          </li>
          <li>
            Pores read {PORE_WORDS[result.pore_visibility]?.toLowerCase() ||
              result.pore_visibility}{' '}
            across the five zones.
          </li>
        </ul>
      </div>
    </>
  )
}

function Lighting({ result, settings }) {
  const light = result.lighting || {}
  const minBrightness = settings?.min_brightness ?? 0.25
  const maxGlare = settings?.max_glare_ratio ?? 0.15
  const minSharpness = settings?.min_sharpness ?? 25
  const maxCheek = settings?.max_cheek_light_diff ?? 0.1
  return (
    <div className="lab-light">
      <h3>Lighting gate</h3>
      <p className="lab-muted">
        These are the checks that decide whether a photo is scored at all. The
        thresholds come from the live engine settings.
      </p>
      <div className="lab-rows">
        <LightingRow
          label="Brightness"
          value={(light.brightness_score ?? 0).toFixed(2)}
          limit={`min ${minBrightness}`}
          ok={(light.brightness_score ?? 0) >= minBrightness}
        />
        <LightingRow
          label="Glare ratio"
          value={(light.glare_ratio ?? 0).toFixed(3)}
          limit={`max ${maxGlare}`}
          ok={(light.glare_ratio ?? 0) <= maxGlare}
        />
        <LightingRow
          label="Sharpness"
          value={(light.sharpness ?? 0).toFixed(1)}
          limit={`min ${minSharpness}`}
          ok={(light.sharpness ?? 0) >= minSharpness}
        />
        <LightingRow
          label="Face brightness"
          value={(light.face_brightness ?? 0).toFixed(2)}
          limit="diagnostic"
          ok
        />
        <LightingRow
          label="Face contrast"
          value={(light.face_contrast ?? 0).toFixed(2)}
          limit="diagnostic"
          ok
        />
        {light.cheek_light_difference != null && (
          <LightingRow
            label="Cheek light balance"
            value={light.cheek_light_difference.toFixed(3)}
            limit={`max ${maxCheek}`}
            ok={light.cheek_light_difference <= maxCheek}
            warn={light.side_light}
          />
        )}
      </div>
      {light.side_light && (
        <p className="lab-framing-warn">
          One side of the face is brighter than the other. That can read as
          pigment on the wrong side, so pigmentation is not assessed. Face a
          window or use even light for a reliable pigment reading.
        </p>
      )}
    </div>
  )
}

function NoteField({ entry, onChange }) {
  return (
    <label className="lab-note">
      <span>Lab note</span>
      <textarea
        rows={2}
        value={entry.note || ''}
        placeholder="e.g. window light, 10am, no product, front camera"
        onChange={(event) => onChange(entry.id, event.target.value)}
      />
    </label>
  )
}

function GroupComparison({ group, selectedId, onSelect }) {
  if (!group || group.length < 2) return null

  return (
    <div className="lab-group">
      <div className="lab-group-head">
        <h3>Three-angle comparison</h3>
        <span className="lab-muted">
          {group.length} views · pick one to inspect
        </span>
      </div>
      <div className="lab-group-grid">
        {group.map((entry) => {
          const result = entry.result || {}
          const light = result.lighting || {}
          const flags = result.hyperpigmentation_flags || {}
          const pigmentMap = result.region_metrics?.pigment
          const tZone = result.oiliness_zones?.t_zone_shine_index ?? 0
          const uZone = result.oiliness_zones?.u_zone_shine_index ?? 0
          const pigment =
            flags.pigment_assessed === false
              ? 'Not assessed'
              : PIGMENT_WORDS[flags.severity] || '—'

          return (
            <button
              key={entry.id}
              type="button"
              className={`lab-group-card ${
                entry.id === selectedId ? 'is-active' : ''
              }`}
              aria-pressed={entry.id === selectedId}
              onClick={() => onSelect(entry)}
            >
              <span className="lab-group-top">
                <span className="lab-group-pose">
                  {POSE_SHORT[entry.pose] || 'View'}
                </span>
                <span
                  className={`lab-badge ${entry.ok ? 'is-good' : 'is-bad'}`}
                >
                  {entry.ok ? 'Scored' : 'Rejected'}
                </span>
              </span>
              {entry.ok ? (
                <dl>
                  <div>
                    <dt>Texture</dt>
                    <dd>{result.texture_score}</dd>
                  </div>
                  <div>
                    <dt>Shine T/U</dt>
                    <dd>
                      {Math.round(tZone * 100)} / {Math.round(uZone * 100)}
                    </dd>
                  </div>
                  <div>
                    <dt>Pigment</dt>
                    <dd>{pigment}</dd>
                  </div>
                  <div>
                    <dt>Cheek L/R</dt>
                    <dd>
                      {pigmentMap
                        ? `${pigmentMap.left_cheek.toFixed(
                            2,
                          )} / ${pigmentMap.right_cheek.toFixed(2)}`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Cheek light</dt>
                    <dd>{light.side_light ? 'Uneven' : 'Even'}</dd>
                  </div>
                  <div>
                    <dt>Δ cheek light</dt>
                    <dd>
                      {light.cheek_light_difference != null
                        ? light.cheek_light_difference.toFixed(3)
                        : '—'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <span className="lab-group-error">
                  {entry.error?.code || 'rejected'}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className="lab-muted">
        Compare the cheek columns. A view marked “Not assessed” had uneven light;
        the same cheek may be readable in another view.
      </p>
    </div>
  )
}

function ResultView({
  entry,
  photoUrl,
  note,
  onNote,
  onCopy,
  previous,
  engineSettings,
}) {
  if (!entry) return null

  if (!entry.ok) {
    const error = entry.error || {}
    const fixes = FIXES[error.code] || [
      'Retake the photo in even daylight with the whole face in frame.',
    ]
    return (
      <div className="lab-panel-body">
        <div className="lab-verdict is-bad">
          <AlertIcon />
          <div>
            <strong>Engine rejected the photo</strong>
            <span>
              {formatDay(entry.at)} {formatTime(entry.at)} ·{' '}
              {entry.latency} ms · code {error.code || 'unknown'}
            </span>
          </div>
        </div>

        <p className="lab-message">{error.message}</p>

        {error.retake && <p className="lab-chip">Retake requested</p>}

        <h3>Try this</h3>
        <ul className="lab-fixes">
          {fixes.map((fix) => (
            <li key={fix}>{fix}</li>
          ))}
        </ul>

        {error.detail &&
          Object.keys(error.detail).some(
            (key) => !['code', 'message', 'retake'].includes(key),
          ) && (
            <details className="lab-raw">
              <summary>Error detail from the engine</summary>
              <pre>{JSON.stringify(error.detail, null, 2)}</pre>
            </details>
          )}

        <NoteField entry={entry} onChange={onNote} />
      </div>
    )
  }

  const result = entry.result
  const faceSpan = result.face_span
  const framing = faceSpan ?? result.face_ratio
  const framingTarget = faceSpan != null ? 0.22 : 0.18
  const closeTarget = faceSpan != null ? 0.55 : 0.5

  return (
    <div className="lab-panel-body">
      <div className="lab-verdict is-good">
        <CheckIcon />
        <div>
          <strong>Engine returned a reading</strong>
          <span>
            {formatDay(entry.at)} {formatTime(entry.at)} · {entry.latency} ms ·
            scan {entry.id.slice(0, 8)}
          </span>
        </div>
      </div>

      {framing != null && framing < framingTarget && (
        <p className="lab-framing-warn">
          Face span is {Math.round(framing * 100)}% of the frame. Move closer so
          the face fills more of the camera; texture and pigment are more
          reliable on a larger crop.
        </p>
      )}
      {framing != null && framing > closeTarget && (
        <p className="lab-framing-warn">
          Face span is {Math.round(framing * 100)}% of the frame. The face is
          very close; move back slightly so the forehead and chin stay inside
          the frame.
        </p>
      )}

      {photoUrl ? (
        <figure className="lab-shot">
          <img src={photoUrl} alt="The photo sent to the engine" />
          <figcaption>
            Camera captures match the mirrored preview, so left and right mean
            what you saw. Uploads are shown as provided.
          </figcaption>
        </figure>
      ) : (
        <p className="lab-muted lab-muted--box">
          The photo is not kept between reloads. The scores are still here.
        </p>
      )}

      <Metrics result={result} />
      <RegionTable metrics={result.region_metrics} />
      <RepeatCheck entry={entry} previous={previous} />
      <Lighting result={result} settings={engineSettings} />

      <p className="lab-summary">{result.plain_language_summary}</p>

      <div className="lab-actions">
        <button type="button" className="lab-button" onClick={onCopy}>
          Copy raw JSON
        </button>
      </div>

      <details className="lab-raw">
        <summary>Raw engine response</summary>
        <pre>{JSON.stringify(result, null, 2)}</pre>
      </details>

      <NoteField entry={entry} onChange={onNote} />
    </div>
  )
}

function recipeScan(result) {
  return {
    texture_score: result.texture_score,
    pore_visibility: result.pore_visibility,
    oiliness_zones: result.oiliness_zones,
    hyperpigmentation_flags: result.hyperpigmentation_flags,
    lighting: result.lighting,
    face_span: result.face_span,
  }
}

function RecipeTest({ entry, views, onTest }) {
  const [budget, setBudget] = useState(26000)
  const [skinType, setSkinType] = useState('normal')
  const [concerns, setConcerns] = useState([])
  const [result, setResult] = useState(null)
  const [fusion, setFusion] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fused = Array.isArray(views) && views.length > 1

  function toggleConcern(key) {
    setConcerns((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
  }

  async function handleRun() {
    setLoading(true)
    setError('')
    try {
      let scan = recipeScan(entry.result)
      let fusedResponse = null
      if (fused) {
        fusedResponse = await fuseScans(views)
        scan = fusedResponse.scan
      }
      const data = await previewBudget(
        {
          skinType,
          concerns,
          budget: Math.max(0, Number(budget) || 0),
          scan,
        },
        true,
      )
      setFusion(fusedResponse)
      setResult(data)
      onTest?.({
        budget: Math.max(0, Number(budget) || 0),
        skinType,
        concerns,
        result: data,
        source: fused ? 'fused' : 'single',
        fusion: fusedResponse,
      })
    } catch (runError) {
      setError(runError.message || 'Could not test the routine.')
      setResult(null)
      setFusion(null)
    } finally {
      setLoading(false)
    }
  }

  const basis = Array.isArray(result?.scan_signals?.basis)
    ? result.scan_signals.basis
    : []
  const products = Array.isArray(result?.products) ? result.products : []

  const fusedScan = fusion?.scan
  const fusedFlags = fusedScan?.hyperpigmentation_flags
  const fusedZones = (fusedFlags?.affected_zones || []).map(
    (zone) => ZONE_LABELS[zone] || zone,
  )
  const fusedPigment = !fusedFlags
    ? ''
    : fusedFlags.pigment_assessed === false
      ? 'not assessed'
      : fusedFlags.severity === 'none'
        ? 'none'
        : `${PIGMENT_WORDS[fusedFlags.severity] || fusedFlags.severity}${
            fusedZones.length
              ? ` · ${fusedZones.join(', ')}`
              : ' · side uncertain'
          }`
  const fusedCoverage = fusedFlags?.pigment_coverage
  const fusedMissing = (fusedCoverage?.unassessed_zones || []).map(
    (zone) => ZONE_LABELS[zone] || zone,
  )
  const fusedCoverageIncomplete =
    fusedCoverage?.complete === false &&
    fusedFlags?.pigment_assessed !== false

  return (
    <div className="lab-recipe">
      <div className="lab-recipe-head">
        <h3>{fused ? 'Fused routine' : 'Recipe lab'}</h3>
        <span className="lab-chip">
          {fused ? 'Fused 3-view' : 'Lab only'}
        </span>
      </div>
      <p className="lab-muted">
        {fused
          ? 'One profile from the front, left-turn and right-turn views. The front owns T-zone, pores and texture; the side views supply the exposed cheek. One routine, not three.'
          : 'Test the routine this scan would produce. The customer app still uses self-report and budget until this passes.'}
      </p>

      <div className="lab-recipe-controls">
        <label className="lab-recipe-field">
          <span>Budget (₦)</span>
          <input
            type="number"
            min="0"
            step="1000"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
          />
        </label>
        <label className="lab-recipe-field">
          <span>Skin type</span>
          <select
            value={skinType}
            onChange={(event) => setSkinType(event.target.value)}
          >
            {SKIN_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="lab-recipe-concerns">
        <legend>Your concerns</legend>
        {RECIPE_CONCERNS.map((concern) => (
          <label className="lab-recipe-check" key={concern.key}>
            <input
              type="checkbox"
              checked={concerns.includes(concern.key)}
              onChange={() => toggleConcern(concern.key)}
            />
            <span>{concern.label}</span>
          </label>
        ))}
      </fieldset>

      <button
        type="button"
        className="lab-button lab-button--primary"
        onClick={handleRun}
        disabled={loading}
      >
        {loading ? 'Testing…' : fused ? 'Test fused routine' : 'Test routine'}
      </button>

      {error && (
        <div className="lab-inline-alert" role="alert">
          <AlertIcon />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="lab-recipe-result">
          {fusion && (
            <>
              <div className="lab-fusion-basis">
                <span className="lab-chip">Fused profile</span>
                {fusion.basis.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
              <div className="lab-fusion-summary">
                <span>Texture {fusedScan?.texture_score ?? '—'}</span>
                <span>
                  T-zone{' '}
                  {Math.round(
                    (fusedScan?.oiliness_zones?.t_zone_shine_index ?? 0) *
                      100,
                  )}
                  /100
                </span>
                <span>
                  U-zone{' '}
                  {Math.round(
                    (fusedScan?.oiliness_zones?.u_zone_shine_index ?? 0) *
                      100,
                  )}
                  /100
                </span>
                <span>Pigment: {fusedPigment || '—'}</span>
                {fusedCoverageIncomplete && (
                  <span className="lab-fusion-warn">
                    Not assessed: {fusedMissing.join(', ') || 'one side'}
                  </span>
                )}
              </div>
            </>
          )}

          {basis.length > 0 && (
            <div className="lab-recipe-basis">
              {basis.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          )}

          {result.treatment_reason && (
            <p className="lab-recipe-reason">
              {result.treatment_reason}
            </p>
          )}

          <p className="lab-recipe-message">{result.message}</p>

          <div className="lab-recipe-flags">
            <span>
              Goals: {result.goals?.join(', ') || 'none'}
            </span>
            <span>
              Flags: {result.diagnostic_flags?.join(', ') || 'none'}
            </span>
            <span>
              Max active/week:{' '}
              {result.max_weekly_active_frequency ?? '—'}
            </span>
            <span>
              Barrier priority: {result.barrier_priority ? 'yes' : 'no'}
            </span>
            <span>SPF enforced: {result.spf_enforced ? 'yes' : 'no'}</span>
          </div>

          {Array.isArray(result.safety_notes) &&
            result.safety_notes.length > 0 && (
              <ul className="lab-recipe-safety">
                {result.safety_notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}

          {products.length > 0 ? (
            <ul className="lab-recipe-products">
              {products.map((product) => (
                <li key={`${product.slot}-${product.name}`}>
                  <span className="lab-recipe-product-slot">
                    {product.slot}
                  </span>
                  <strong>{product.name}</strong>
                  <span>
                    {product.brand} · {formatNaira(product.retail_price_ngn)}
                  </span>
                  <span className="lab-recipe-product-use">
                    {product.usage}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lab-muted">
              No products revealed.
              {!result.feasible &&
                ` Shortfall ${formatNaira(result.shortfall_ngn || 0)}.`}
            </p>
          )}

          {result.totals && (
            <p className="lab-recipe-total">
              Retail {formatNaira(result.totals.retail_ngn)} · Final{' '}
              {formatNaira(result.totals.final_ngn)}
            </p>
          )}

          <p className="lab-muted">
            Sample catalog only. No payment or order is connected.
          </p>
        </div>
      )}
    </div>
  )
}

export default function Lab() {
  const [consent, setConsent] = useState(loadConsent)
  const [settings, setSettings] = useState(null)
  const [engineState, setEngineState] = useState('checking')
  const [phase, setPhase] = useState('idle')
  const [countdown, setCountdown] = useState(3)
  const [captureMode, setCaptureMode] = useState('single')
  const [poseIndex, setPoseIndex] = useState(0)
  const [groupProgress, setGroupProgress] = useState(0)
  const [poseStatus, setPoseStatus] = useState('checking')
  const [poseMessage, setPoseMessage] = useState('Checking angle…')
  const [poseYaw, setPoseYaw] = useState(null)
  const [poseReady, setPoseReady] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [notice, setNotice] = useState('')
  const [stage, setStage] = useState(0)
  const [history, setHistory] = useState(loadHistory)
  const [recipeTests, setRecipeTests] = useState(loadRecipeTests)
  const [selectedId, setSelectedId] = useState(null)
  const [photos, setPhotos] = useState({})
  const [fullPhotos, setFullPhotos] = useState({})
  const [includePhotos, setIncludePhotos] = useState(false)
  const [copied, setCopied] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const poseCanvasRef = useRef(null)
  const poseBusyRef = useRef(false)
  const poseCheckToken = useRef(0)
  const resultRef = useRef(null)
  const fileInputRef = useRef(null)
  const streamRef = useRef(null)
  const requestRef = useRef(0)
  const captureGuard = useRef(false)
  const captureModeRef = useRef('single')
  const groupCapturesRef = useRef([])
  const previewsRef = useRef({})
  const historyRef = useRef(history)
  const recipeTestsRef = useRef(recipeTests)

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(() => {
    recipeTestsRef.current = recipeTests
  }, [recipeTests])

  const selected = history.find((entry) => entry.id === selectedId) || null
  const selectedPhoto = selectedId
    ? previewsRef.current[selectedId] || null
    : null
  const selectedIndex = history.findIndex((entry) => entry.id === selectedId)
  const previousScored =
    selected?.ok && selectedIndex >= 0
      ? history
          .slice(selectedIndex + 1)
          .find(
            (entry) =>
              entry.ok && entry.group_id !== selected.group_id,
          ) || null
      : null
  const selectedGroup = selected?.group_id
    ? history
        .filter((entry) => entry.group_id === selected.group_id)
        .sort((a, b) => a.pose_index - b.pose_index)
    : null
  const groupViews =
    selectedGroup && selectedGroup.length > 1
      ? selectedGroup
          .filter((entry) => entry.ok)
          .map((entry) => ({
            pose: entry.pose,
            scan: recipeScan(entry.result),
          }))
      : null

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  function stopCamera() {
    requestRef.current += 1
    stopStream()
    setCameraOn(false)
  }

  useEffect(() => {
    return () => {
      requestRef.current += 1
      stopStream()
      Object.values(previewsRef.current).forEach((url) =>
        URL.revokeObjectURL(url),
      )
    }
  }, [])

  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [cameraOn])

  useEffect(() => {
    if (phase !== 'done' && phase !== 'error') return
    if (window.innerWidth >= 980) return
    const panel = resultRef.current
    if (!panel) return
    if (panel.getBoundingClientRect().top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches
      panel.scrollIntoView({
        block: 'start',
        behavior: reduce ? 'auto' : 'smooth',
      })
    }
  }, [phase, selectedId])

  useEffect(() => {
    if (phase !== 'scanning') {
      setStage(0)
      return undefined
    }
    const interval = window.setInterval(() => {
      setStage((current) => Math.min(current + 1, STAGES.length - 1))
    }, 850)
    return () => window.clearInterval(interval)
  }, [phase])

  useEffect(() => {
    if (captureModeRef.current === 'three') return undefined
    if (phase !== 'camera' || !cameraOn || countdown <= 0) return undefined
    const timer = window.setTimeout(
      () => setCountdown((current) => current - 1),
      1000,
    )
    return () => window.clearTimeout(timer)
  }, [phase, cameraOn, countdown])

  useEffect(() => {
    if (captureModeRef.current === 'three') return
    if (phase !== 'camera' || !cameraOn || countdown > 0) return
    if (captureGuard.current) return
    captureGuard.current = true
    captureNow()
    // captureNow only reads refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, cameraOn, countdown])

  useEffect(() => {
    poseCheckToken.current += 1
    poseBusyRef.current = false
    setPoseReady(false)
    setPoseStatus('checking')
    setPoseMessage('Checking angle…')
    setPoseYaw(null)
  }, [poseIndex, captureMode])

  useEffect(() => {
    if (
      phase !== 'camera' ||
      !cameraOn ||
      captureMode !== 'three' ||
      poseReady
    ) {
      return undefined
    }
    const timer = window.setInterval(() => {
      checkPose()
    }, 800)
    return () => window.clearInterval(timer)
    // checkPose only reads refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, cameraOn, captureMode, poseIndex, poseReady])

  useEffect(() => {
    if (phase !== 'camera' || captureMode !== 'three' || !poseReady) {
      return undefined
    }
    const timer = window.setTimeout(async () => {
      if (captureGuard.current) return
      poseBusyRef.current = true
      const token = poseCheckToken.current
      try {
        const data = await readPose()
        if (token !== poseCheckToken.current) return
        if (!data || !data.face_detected) {
          setPoseReady(false)
          setPoseStatus(data ? 'noface' : 'turn')
          setPoseMessage(data ? 'Face the camera' : 'Checking angle…')
          return
        }
        const yaw = Number(data.yaw_degrees ?? 0)
        setPoseYaw(yaw)
        const feedback = poseFeedback(
          POSES[poseIndex]?.key || 'front',
          yaw,
        )
        if (!feedback.ready) {
          setPoseReady(false)
          setPoseStatus('turn')
          setPoseMessage(feedback.message)
          return
        }
        if (captureGuard.current) return
        captureGuard.current = true
        captureNow()
      } catch {
        setPoseReady(false)
        setPoseStatus('error')
        setPoseMessage('Pose check unavailable — capture now')
      } finally {
        poseBusyRef.current = false
      }
    }, 350)
    return () => window.clearTimeout(timer)
    // readPose and captureNow only read refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, captureMode, poseReady, poseIndex])

  async function readPose() {
    if (captureModeRef.current !== 'three') return null
    const video = videoRef.current
    const canvas = poseCanvasRef.current
    if (!video || !canvas || !video.videoWidth) return null

    const width = 320
    const height = Math.max(
      1,
      Math.round((video.videoHeight / video.videoWidth) * width),
    )
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return null

    context.save()
    context.translate(width, 0)
    context.scale(-1, 1)
    context.drawImage(video, 0, 0, width, height)
    context.restore()

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.7)
    })
    if (!blob) return null
    return analyzePose(blob, POSES[poseIndex]?.key)
  }

  async function checkPose() {
    if (poseBusyRef.current || captureModeRef.current !== 'three') return
    poseBusyRef.current = true
    const token = poseCheckToken.current

    try {
      const data = await readPose()
      if (token !== poseCheckToken.current) return
      if (!data) return
      if (!data.face_detected) {
        setPoseReady(false)
        setPoseStatus('noface')
        setPoseMessage('Face the camera')
        setPoseYaw(null)
        return
      }
      const yaw = Number(data.yaw_degrees ?? 0)
      setPoseYaw(yaw)
      const feedback = poseFeedback(
        POSES[poseIndex]?.key || 'front',
        yaw,
      )
      setPoseReady(feedback.ready)
      setPoseStatus(feedback.ready ? 'ok' : 'turn')
      setPoseMessage(feedback.message)
    } catch {
      if (token !== poseCheckToken.current) return
      setPoseReady(false)
      setPoseStatus('error')
      setPoseMessage('Pose check unavailable — capture now')
      setPoseYaw(null)
    } finally {
      poseBusyRef.current = false
    }
  }

  async function loadSettings() {
    setEngineState('checking')
    try {
      const response = await fetch('/api/v1/scan/settings')
      if (!response.ok) throw new Error('settings failed')
      setSettings(await response.json())
      setEngineState('ok')
    } catch {
      setSettings(null)
      setEngineState('error')
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  function updateConsent(value) {
    setConsent(value)
    try {
      localStorage.setItem(CONSENT_KEY, value ? 'yes' : 'no')
    } catch {
      // Consent still holds for this session.
    }
  }

  function commitEntry(entry) {
    const next = [entry, ...historyRef.current].slice(0, MAX_HISTORY)
    historyRef.current = next
    setHistory(next)
    persist(next)
    setSelectedId(entry.id)
    setPhase(entry.ok ? 'done' : 'error')
  }

  async function runScan(file, previewUrl, thumb, full, id = makeId()) {
    previewsRef.current[id] = previewUrl
    if (thumb) {
      setPhotos((current) => ({ ...current, [id]: thumb }))
    }
    if (full) {
      setFullPhotos((current) => ({ ...current, [id]: full }))
    }
    setSelectedId(id)
    setPhase('scanning')
    setNotice('')
    const started = performance.now()

    try {
      const result = await analyzeScan(file)
      const latency = Math.round(performance.now() - started)
      commitEntry({
        id,
        at: new Date().toISOString(),
        ok: true,
        latency,
        result,
        note: '',
      })
    } catch (error) {
      const latency = Math.round(performance.now() - started)
      commitEntry({
        id,
        at: new Date().toISOString(),
        ok: false,
        latency,
        error: {
          code: error.code || 'unknown',
          message:
            error.message || 'The engine could not read that photo.',
          retake: Boolean(error.retake),
          detail: error.detail || null,
        },
        note: '',
      })
    }
  }

  async function runGroup(captures) {
    const groupId = makeId()
    setPhase('scanning')
    setSelectedId(null)
    setGroupProgress(0)
    const entries = []

    for (let index = 0; index < captures.length; index += 1) {
      const capture = captures[index]
      const id = makeId()
      previewsRef.current[id] = capture.url
      if (capture.thumb) {
        setPhotos((current) => ({ ...current, [id]: capture.thumb }))
      }
      if (capture.full) {
        setFullPhotos((current) => ({ ...current, [id]: capture.full }))
      }
      setGroupProgress(index)
      const started = performance.now()

      try {
        const result = await analyzeScan(capture.file)
        entries.push({
          id,
          group_id: groupId,
          pose: capture.pose,
          pose_index: index,
          at: new Date().toISOString(),
          ok: true,
          latency: Math.round(performance.now() - started),
          result,
          note: '',
        })
      } catch (error) {
        entries.push({
          id,
          group_id: groupId,
          pose: capture.pose,
          pose_index: index,
          at: new Date().toISOString(),
          ok: false,
          latency: Math.round(performance.now() - started),
          error: {
            code: error.code || 'unknown',
            message:
              error.message || 'The engine could not read that photo.',
            retake: Boolean(error.retake),
            detail: error.detail || null,
          },
          note: '',
        })
      }
    }

    const next = [...entries, ...historyRef.current].slice(0, MAX_HISTORY)
    historyRef.current = next
    setHistory(next)
    persist(next)
    const firstOk = entries.find((entry) => entry.ok) || entries[0]
    setSelectedId(firstOk?.id || null)
    setPhase(firstOk?.ok ? 'done' : 'error')
    setGroupProgress(0)
    groupCapturesRef.current = []
  }

  async function startScan(mode = 'single') {
    if (!consent) {
      setNotice('Tick the lab consent box first. It is stored on this device.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'This browser cannot open a camera here. Use the upload button instead.',
      )
      return
    }

    const request = ++requestRef.current
    const firstCountdown = mode === 'three' ? POSES[0].countdown : 3
    captureModeRef.current = mode
    poseCheckToken.current += 1
    poseBusyRef.current = false
    setPoseReady(false)
    setPoseStatus('checking')
    setPoseMessage('Checking angle…')
    setPoseYaw(null)
    setCaptureMode(mode)
    setPoseIndex(0)
    setGroupProgress(0)
    groupCapturesRef.current = []
    setNotice('')
    setCameraError('')
    setSelectedId(null)
    setCountdown(firstCountdown)
    setPhase('requesting')
    captureGuard.current = false
    stopStream()

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      })
      if (request !== requestRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      setCameraOn(true)
      setPhase('camera')
      setCountdown(firstCountdown)
    } catch {
      if (request !== requestRef.current) return
      setCameraError(
        'The camera did not open. Allow camera access, or upload a photo.',
      )
      setPhase('idle')
    }
  }

  function cancelCapture() {
    stopCamera()
    poseCheckToken.current += 1
    poseBusyRef.current = false
    groupCapturesRef.current.forEach((capture) =>
      URL.revokeObjectURL(capture.url),
    )
    groupCapturesRef.current = []
    captureGuard.current = false
    setPoseReady(false)
    setPoseStatus('checking')
    setPoseMessage('Checking angle…')
    setPoseYaw(null)
    setPoseIndex(0)
    setGroupProgress(0)
    setCountdown(3)
    setPhase('idle')
  }

  function captureNow() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      stopCamera()
      setCameraError(
        'The camera was not ready. Try again, or upload a photo.',
      )
      setPhase('idle')
      captureGuard.current = false
      return
    }

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setCameraError('The browser could not draw the frame.')
      setPhase('idle')
      return
    }

    // Match the mirrored preview so left and right mean the same thing to the
    // person who just looked at the screen.
    context.save()
    context.translate(canvas.width, 0)
    context.scale(-1, 1)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    context.restore()
    const thumb = thumbFromSource(canvas)
    const full = fullFromSource(canvas)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('The photo could not be captured. Try again.')
          setPhase('idle')
          captureGuard.current = false
          return
        }
        const file = new File([blob], `scan-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        })
        const url = URL.createObjectURL(blob)
        if (captureModeRef.current === 'three') {
          const pose = POSES[poseIndex]
          groupCapturesRef.current = [
            ...groupCapturesRef.current,
            { file, url, thumb, full, pose: pose.key },
          ]
          poseCheckToken.current += 1
          poseBusyRef.current = false
          setPoseReady(false)
          setPoseStatus('checking')
          setPoseMessage('Checking angle…')
          setPoseYaw(null)
          if (poseIndex < POSES.length - 1) {
            setPoseIndex(poseIndex + 1)
            setCountdown(POSES[poseIndex + 1].countdown)
            captureGuard.current = false
          } else {
            stopCamera()
            runGroup(groupCapturesRef.current)
          }
        } else {
          stopCamera()
          runScan(file, url, thumb, full)
        }
      },
      'image/jpeg',
      0.92,
    )
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!consent) {
      setNotice('Tick the lab consent box first. It is stored on this device.')
      return
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setNotice('Use a JPEG, PNG or WEBP photo.')
      return
    }
    if (file.size > MAX_BYTES) {
      setNotice('Use a photo under 8 MB.')
      return
    }

    stopCamera()
    setCameraError('')
    setNotice('')
    const id = makeId()
    const url = URL.createObjectURL(file)
    runScan(file, url, null, null, id)

    try {
      const bitmap = await createImageBitmap(file)
      const thumb = thumbFromSource(bitmap)
      const full = fullFromSource(bitmap)
      bitmap.close?.()
      setPhotos((current) => ({ ...current, [id]: thumb }))
      if (full) {
        setFullPhotos((current) => ({ ...current, [id]: full }))
      }
    } catch {
      // The scan still runs without a thumbnail.
    }
  }

  function selectEntry(entry) {
    stopCamera()
    setCameraError('')
    setSelectedId(entry.id)
    setPhase(entry.ok ? 'done' : 'error')
  }

  function recordRecipeTest(entry, payload) {
    const next = [
      {
        id: makeId(),
        at: new Date().toISOString(),
        scan_entry_id: entry.id,
        scan_id: entry.result?.scan_id ?? null,
        group_id: entry.group_id ?? null,
        pose:
          payload.source === 'fused'
            ? 'fused'
            : entry.pose ?? null,
        source: payload.source || 'single',
        fusion: payload.fusion || null,
        budget_ngn: payload.budget,
        skin_type: payload.skinType || null,
        concerns: payload.concerns,
        result: payload.result,
      },
      ...recipeTestsRef.current,
    ].slice(0, 20)
    recipeTestsRef.current = next
    setRecipeTests(next)
    persistRecipeTests(next)
  }

  function updateNote(id, note) {
    const next = historyRef.current.map((entry) =>
      entry.id === id ? { ...entry, note } : entry,
    )
    historyRef.current = next
    setHistory(next)
    persist(next)
  }

  async function copyJson() {
    if (!selected?.result) return
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(selected.result, null, 2),
      )
      setCopied('Copied')
    } catch {
      setCopied('Copy failed')
    }
    window.setTimeout(() => setCopied(''), 1600)
  }

  function downloadSession() {
    const payload = {
      app: 'Skin Recipe Scan Lab',
      exported_at: new Date().toISOString(),
      engine: settings,
      photo_note: includePhotos
        ? 'photos included as data URLs'
        : 'photos not included',
      entries: history.map((entry) => ({
        ...entry,
        photo: includePhotos ? photos[entry.id] || null : undefined,
        photo_full: includePhotos ? fullPhotos[entry.id] || null : undefined,
      })),
      recipe_tests: recipeTestsRef.current,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const link = document.createElement('a')
    link.href = url
    link.download = `skinrecipe-scan-lab-${stamp}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function clearHistory() {
    if (
      !window.confirm(
        'Clear all local scan results and notes? Export them first if you need them for calibration.',
      )
    ) {
      return
    }
    Object.values(previewsRef.current).forEach((url) =>
      URL.revokeObjectURL(url),
    )
    previewsRef.current = {}
    historyRef.current = []
    setHistory([])
    setPhotos({})
    setFullPhotos({})
    setRecipeTests([])
    recipeTestsRef.current = []
    persist([])
    persistRecipeTests([])
    setSelectedId(null)
    setPhase('idle')
  }

  const scanning = phase === 'scanning'
  const requesting = phase === 'requesting'
  const inCamera = phase === 'camera'

  return (
    <div className="lab">
      <header className="lab-head">
        <div>
          <p className="lab-kicker">Skin Recipe · internal tool</p>
          <h1>Scan Lab</h1>
          <p className="lab-lede">
            One tap opens the camera for the three-angle scan: front, turn left,
            turn right. The three views are fused into one profile before the
            routine. Every score, threshold and rejection is shown raw so the
            scan can be tuned; single photo is a debug fallback.
          </p>
        </div>
        <div className="lab-head-side">
          <span className={`lab-engine is-${engineState}`}>
            <span className="lab-dot" aria-hidden="true" />
            {engineState === 'ok'
              ? 'API connected'
              : engineState === 'error'
                ? 'API unreachable'
                : 'Checking API'}
          </span>
          {settings && (
            <span className="lab-engine-model">
              {settings.model} · {settings.crop_size}px crop
            </span>
          )}
          <div className="lab-head-links">
            <button
              type="button"
              className="lab-link"
              onClick={loadSettings}
            >
              Refresh engine
            </button>
            <a className="lab-link" href="/">
              Back to app
            </a>
          </div>
        </div>
      </header>

      {engineState === 'error' && (
        <div className="lab-alert" role="alert">
          <AlertIcon />
          <span>
            The API did not answer at <code>/api/v1/scan/settings</code>. Start
            the FastAPI server on port 8001 and refresh this page.
          </span>
        </div>
      )}

      <div className="lab-grid">
        <section
          className="lab-panel lab-panel--capture"
          aria-busy={scanning || requesting}
        >
          <div className="lab-panel-head">
            <h2>Capture</h2>
            <span className="lab-muted">
              {requesting
                ? 'Opening camera'
                : inCamera
                  ? 'Camera live'
                  : scanning
                    ? captureMode === 'three'
                      ? 'Reading 3 angles'
                      : 'Sending to engine'
                    : 'Ready'}
            </span>
          </div>

          {inCamera && captureMode === 'three' && (
            <div
              className="lab-pose-bar"
              role="status"
              aria-live="polite"
              title={POSES[poseIndex].hint}
            >
              <span className="lab-chip">Step {poseIndex + 1} of 3</span>
              <strong>{POSES[poseIndex].label}</strong>
              <span className={`lab-pose-feedback is-${poseStatus}`}>
                <span className="lab-pose-dot" aria-hidden="true" />
                {poseMessage}
              </span>
              {poseYaw != null && (
                <span className="lab-pose-yaw">
                  {Math.round(poseYaw)}°
                </span>
              )}
            </div>
          )}

          <div className="lab-stage">
            {requesting ? (
              <div className="lab-placeholder">
                <span className="lab-spinner" aria-hidden="true" />
                <strong>Opening the camera</strong>
                <span>Allow camera access in the browser prompt.</span>
              </div>
            ) : inCamera ? (
              <>
                <video
                  ref={videoRef}
                  className="lab-video"
                  playsInline
                  muted
                  autoPlay
                  aria-label="Live camera preview"
                />
                <div className="lab-guide" aria-hidden="true">
                  <div className="lab-oval" />
                </div>
                {captureMode !== 'three' && (
                  <div
                    className="lab-countdown"
                    role="status"
                    aria-live="polite"
                  >
                    <strong>{countdown}</strong>
                    <span>Hold still · capturing</span>
                  </div>
                )}
              </>
            ) : selectedPhoto ? (
              <img
                className="lab-photo"
                src={selectedPhoto}
                alt="The last photo sent to the engine"
              />
            ) : (
              <div className="lab-placeholder">
                <CameraIcon />
                <strong>No photo yet</strong>
                <span>
                  Press <em>Scan my face</em> for the three-angle scan. The
                  camera opens, guides the front, left and right views, and
                  fuses them into one profile. <em>Single photo</em> is a
                  debug fallback.
                </span>
              </div>
            )}

            {scanning && (
              <div className="lab-scanning" role="status" aria-live="polite">
                <span className="lab-scanline" aria-hidden="true" />
                <div className="lab-scanning-copy">
                  <span className="lab-chip">Scanning</span>
                  <strong>{STAGES[stage]}</strong>
                </div>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="lab-hidden" aria-hidden="true" />
          <canvas
            ref={poseCanvasRef}
            className="lab-hidden"
            aria-hidden="true"
          />

          <div className="lab-controls">
            {inCamera || requesting ? (
              <>
                {inCamera && captureMode === 'three' && (
                  <button
                    type="button"
                    className="lab-button"
                    onClick={() => {
                      if (captureGuard.current) return
                      captureGuard.current = true
                      captureNow()
                    }}
                  >
                    <CameraIcon />
                    Capture now
                  </button>
                )}
                <button
                  type="button"
                  className="lab-button lab-button--ghost"
                  onClick={cancelCapture}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="lab-button lab-button--primary"
                  onClick={() => startScan('three')}
                  disabled={scanning}
                  title="Front, turn left, turn right"
                >
                  <CameraIcon />
                  {scanning ? 'Scanning…' : 'Scan my face'}
                </button>
                <button
                  type="button"
                  className="lab-button"
                  onClick={() => startScan('single')}
                  disabled={scanning}
                  title="Debug single-photo capture"
                >
                  <ReplayIcon />
                  Single photo
                </button>
                <button
                  type="button"
                  className="lab-button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                >
                  <UploadIcon />
                  Upload instead
                </button>
                {history.length > 0 && (
                  <button
                    type="button"
                    className="lab-button lab-button--ghost"
                    onClick={() => {
                      const last = history[0]
                      selectEntry(last)
                    }}
                  >
                    <ReplayIcon />
                    View last
                  </button>
                )}
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="lab-hidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleUpload}
            />
          </div>

          <label className="lab-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => updateConsent(event.target.checked)}
            />
            <span>
              I am testing with my own face or a photo I have permission to
              use. This stays on this device.
            </span>
          </label>

          {cameraError && (
            <div className="lab-inline-alert" role="alert">
              <AlertIcon />
              <span>{cameraError}</span>
            </div>
          )}
          {notice && (
            <div className="lab-inline-alert" role="status">
              <AlertIcon />
              <span>{notice}</span>
            </div>
          )}

          <p className="lab-footnote">
            The live preview and the captured camera frame are both mirrored, so
            left and right match what you see. Uploaded photos are used as
            provided. Photos are kept in memory for this tab only and are not
            written to storage.
          </p>
        </section>

        <section className="lab-panel lab-panel--result" ref={resultRef}>
          <div className="lab-panel-head">
            <h2>Engine response</h2>
            {selected && (
              <span className={`lab-badge ${selected.ok ? 'is-good' : 'is-bad'}`}>
                {selected.ok ? 'Scored' : 'Rejected'}
              </span>
            )}
          </div>

          {!scanning && selectedGroup && selectedGroup.length > 1 && (
            <GroupComparison
              group={selectedGroup}
              selectedId={selectedId}
              onSelect={selectEntry}
            />
          )}

          {scanning ? (
            <div className="lab-thinking">
              <span className="lab-spinner" aria-hidden="true" />
              <strong>{STAGES[stage]}</strong>
              {captureMode === 'three' && (
                <p className="lab-muted">
                  Angle {Math.min(groupProgress + 1, 3)} of 3
                </p>
              )}
              <p className="lab-muted">
                MediaPipe finds the face, crops it, checks the light, then
                scores texture, pores, shine and pigment. Usually under two
                seconds.
              </p>
            </div>
          ) : selected ? (
            <>
              <ResultView
                entry={selected}
                photoUrl={selectedPhoto}
                note={selected.note}
                onNote={updateNote}
                onCopy={copyJson}
                previous={previousScored}
                engineSettings={settings}
              />
              {selected.ok && (
                <RecipeTest
                  key={selected.group_id || selected.id}
                  entry={selected}
                  views={groupViews}
                  onTest={(payload) =>
                    recordRecipeTest(selected, payload)
                  }
                />
              )}
            </>
          ) : (
            <div className="lab-empty">
              <AlertIcon />
              <strong>Nothing scanned yet</strong>
              <p>
                Scan a face or upload a photo. You will see the raw metrics,
                the lighting gate, the engine settings and any retake reason.
              </p>
              <p className="lab-muted">
                First useful test: scan once in good daylight, once in dim
                light, once with glare, once too far away. The last three
                should return a retake code rather than a score.
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="lab-panel lab-panel--history">
        <div className="lab-panel-head">
          <h2>Session history</h2>
          <div className="lab-history-tools">
            <label className="lab-inline-check">
              <input
                type="checkbox"
                checked={includePhotos}
                onChange={(event) => setIncludePhotos(event.target.checked)}
              />
              Include photos in export (360px + 1280px)
            </label>
            <button
              type="button"
              className="lab-button lab-button--small"
              onClick={downloadSession}
              disabled={history.length === 0}
            >
              Download session
            </button>
            <button
              type="button"
              className="lab-button lab-button--small lab-button--ghost"
              onClick={clearHistory}
              disabled={history.length === 0}
            >
              Clear
            </button>
          </div>
        </div>

        {history.length === 0 ? (
          <p className="lab-muted">
            Scans appear here with their result, latency and note. History
            survives a reload; photos do not.
          </p>
        ) : (
          <div className="lab-history-list">
            {history.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`lab-history-item ${
                  entry.id === selectedId ? 'is-active' : ''
                }`}
                aria-pressed={entry.id === selectedId}
                onClick={() => selectEntry(entry)}
              >
                {photos[entry.id] ? (
                  <img src={photos[entry.id]} alt="" />
                ) : (
                  <span className="lab-history-nothumb" aria-hidden="true">
                    <CameraIcon />
                  </span>
                )}
                <span className="lab-history-main">
                  <span className="lab-history-meta">
                    {formatDay(entry.at)} · {formatTime(entry.at)}
                    {entry.pose ? ` · ${POSE_SHORT[entry.pose]}` : ''}
                  </span>
                  <span className="lab-history-score">
                    {entry.ok
                      ? `Texture ${entry.result.texture_score}/100`
                      : entry.error?.code || 'rejected'}
                  </span>
                  {entry.note && (
                    <span className="lab-history-note">{entry.note}</span>
                  )}
                </span>
                <span
                  className={`lab-badge ${entry.ok ? 'is-good' : 'is-bad'}`}
                >
                  {entry.ok ? `${entry.latency} ms` : 'retake'}
                </span>
              </button>
            ))}
          </div>
        )}

        {recipeTests.length > 0 && (
          <div className="lab-recipe-log">
            <h3>Recipe tests</h3>
            <ul>
              {recipeTests.slice(0, 5).map((test) => (
                <li key={test.id}>
                  <span>
                    {formatTime(test.at)} ·{' '}
                    {test.source === 'fused'
                      ? 'Fused'
                      : test.pose
                        ? POSE_SHORT[test.pose]
                        : 'scan'}{' '}
                    · {formatNaira(test.budget_ngn)}
                  </span>
                  <strong>
                    {test.result?.treatment_reason ||
                      test.result?.message ||
                      'No result'}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        )}

        {copied && (
          <p className="lab-muted" role="status">
            {copied}
          </p>
        )}

        <details className="lab-raw lab-raw--settings">
          <summary>Engine settings and thresholds</summary>
          {settings ? (
            <pre>{JSON.stringify(settings, null, 2)}</pre>
          ) : (
            <p className="lab-muted">Settings are unavailable.</p>
          )}
        </details>
      </section>
    </div>
  )
}
