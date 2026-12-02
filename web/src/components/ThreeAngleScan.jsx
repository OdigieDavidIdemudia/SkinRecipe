import { useEffect, useRef, useState } from 'react'
import { analyzeScan, fuseScans } from '../api.js'
import { pickCopy } from '../lib/copyBank.js'
import { CameraIcon } from './Icons.jsx'

const POSES = [
  {
    key: 'front',
    label: 'Look straight ahead',
    hint: 'Keep your whole face inside the oval.',
    seconds: 3,
  },
  {
    key: 'left',
    label: 'Turn your head to the left',
    hint: 'About 30°. Keep both eyes in view.',
    seconds: 3,
  },
  {
    key: 'right',
    label: 'Turn your head to the right',
    hint: 'About 30°. Keep both eyes in view.',
    seconds: 3,
  },
]

const ZONE_LABELS = {
  forehead: 'forehead',
  left_cheek: 'left cheek',
  right_cheek: 'right cheek',
  nose: 'nose',
  chin: 'chin',
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function summaryFor(scan) {
  const parts = []
  const texture = Number(scan.texture_score)
  if (Number.isFinite(texture)) {
    if (texture >= 70) parts.push('Your skin looks relatively smooth in this light.')
    else if (texture >= 55) parts.push('The surface looks a little uneven.')
    else parts.push('The surface looks uneven.')
  }

  const t = Number(scan.oiliness_zones?.t_zone_shine_index ?? 0)
  const u = Number(scan.oiliness_zones?.u_zone_shine_index ?? 0)
  if (t - u >= 0.08) {
    parts.push('Your T-zone is catching more light than your cheeks.')
  } else if (u - t >= 0.08) {
    parts.push('Your cheeks are catching more light than your T-zone.')
  } else {
    parts.push('Shine looks fairly even across the face.')
  }

  const flags = scan.hyperpigmentation_flags || {}
  const zones = (flags.affected_zones || [])
    .map((zone) => ZONE_LABELS[zone] || zone)
    .join(', ')
  if (flags.pigment_assessed === false) {
    parts.push("The light was uneven, so we didn't read dark spots this time.")
  } else if (flags.severity && flags.severity !== 'none') {
    parts.push(
      zones
        ? `We could read some ${flags.severity} dark spots on the ${zones}.`
        : `We could read some ${flags.severity} dark spots.`,
    )
  } else {
    parts.push('No clear dark spots showed in the areas we could check.')
  }

  const missing = scan.hyperpigmentation_flags?.pigment_coverage?.unassessed_zones
  if (
    flags.pigment_assessed !== false &&
    Array.isArray(missing) &&
    missing.length > 0
  ) {
    const labels = missing.map((zone) => ZONE_LABELS[zone] || zone)
    parts.push(`We couldn't check the ${labels.join(' and ')} in this light.`)
  }

  return parts.join(' ')
}

function mergeViews(collected, fused) {
  const front =
    collected.find((view) => view.pose === 'front')?.scan ||
    collected[0]?.scan ||
    {}
  return {
    ...front,
    ...fused.scan,
    lighting: {
      ...(front.lighting || {}),
      ...(fused.scan.lighting || {}),
    },
    fusion_basis: fused.basis,
    used_views: fused.used_views,
    fusion_used: true,
    image_retained: false,
    plain_language_summary: summaryFor(fused.scan),
  }
}

export default function ThreeAngleScan({ active, onComplete, onCancel }) {
  const [status, setStatus] = useState('idle')
  const [poseIndex, setPoseIndex] = useState(0)
  const [countdown, setCountdown] = useState(3)
  const [progress, setProgress] = useState(0)
  const [copyLine, setCopyLine] = useState('')
  const [error, setError] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const cancelledRef = useRef(false)
  const runRef = useRef(0)

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  async function waitForVideoReady() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (videoRef.current?.videoWidth) return true
      await wait(100)
    }
    return false
  }

  async function grabFrame() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      throw new Error('The camera was not ready. Try again.')
    }
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not draw the frame.')
    context.save()
    context.translate(canvas.width, 0)
    context.scale(-1, 1)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    context.restore()
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    )
    if (!blob) throw new Error('The photo could not be captured. Try again.')
    return blob
  }

  async function run() {
    const token = ++runRef.current
    cancelledRef.current = false
    setError('')
    setProgress(0)
    setPoseIndex(0)
    setStatus('requesting')

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error')
      setError('This browser cannot open the camera here. Upload a photo instead.')
      return
    }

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
      if (token !== runRef.current || cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      setStatus('aim')
    } catch {
      if (token !== runRef.current) return
      setStatus('error')
      setError(
        'The camera did not open. Allow camera access, or upload a photo instead.',
      )
      return
    }

    try {
      const ready = await waitForVideoReady()
      if (!ready) {
        throw new Error(
          'The camera did not start. Give it a moment, then try again.',
        )
      }

      const collected = []
      for (let index = 0; index < POSES.length; index += 1) {
        if (token !== runRef.current || cancelledRef.current) return
        setPoseIndex(index)
        setStatus('aim')
        setCopyLine(pickCopy('live_scan_in_progress'))
        await wait(900)
        for (let value = POSES[index].seconds; value > 0; value -= 1) {
          if (token !== runRef.current || cancelledRef.current) return
          setCountdown(value)
          setStatus('countdown')
          await wait(800)
        }
        if (token !== runRef.current || cancelledRef.current) return
        setStatus('capturing')
        const blob = await grabFrame()
        const file = new File([blob], `skin-${POSES[index].key}.jpg`, {
          type: 'image/jpeg',
        })
        const scan = await analyzeScan(file)
        if (token !== runRef.current) return
        collected.push({ pose: POSES[index].key, scan })
        setProgress(collected.length)
      }

      setStatus('fusing')
      const fused = await fuseScans(collected)
      if (token !== runRef.current) return
      stopStream()
      setStatus('done')
      onComplete?.(mergeViews(collected, fused))
    } catch (scanError) {
      if (token !== runRef.current) return
      stopStream()
      setStatus('error')
      setError(
        scanError.message ||
          'We could not finish the three views. Try again in even light.',
      )
    }
  }

  useEffect(() => {
    if (!active) {
      cancelledRef.current = true
      runRef.current += 1
      stopStream()
      setStatus('idle')
      return undefined
    }
    run()
    return () => {
      cancelledRef.current = true
      runRef.current += 1
      stopStream()
    }
    // run is intentionally tied to the open state only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  useEffect(() => {
    if (status !== 'idle' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [status])

  if (!active) return null

  const pose = POSES[poseIndex]
  const busy = ['requesting', 'fusing', 'done'].includes(status)

  return (
    <div className="three-angle" aria-live="polite">
      <div className="three-angle-head">
        <div>
          <span className="status status--scan">Three-angle scan</span>
          <p className="three-angle-title">
            {status === 'fusing'
              ? 'Combining the three views…'
              : status === 'requesting'
                ? 'Opening the camera…'
                : pose.label}
          </p>
          <p className="form-hint">
            {status === 'fusing'
              ? 'One profile, then one routine.'
              : pose.hint}
          </p>
          {copyLine && status !== 'fusing' && (
            <p className="three-angle-copy">{copyLine}</p>
          )}
        </div>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => {
            cancelledRef.current = true
            runRef.current += 1
            stopStream()
            onCancel?.()
          }}
        >
          Cancel
        </button>
      </div>

      <div className="three-angle-stage">
        <video
          ref={videoRef}
          className="three-angle-video"
          playsInline
          muted
          autoPlay
          aria-label="Camera preview"
        />
        <div className="three-angle-guide" aria-hidden="true">
          <div className="three-angle-oval" />
        </div>
        {status === 'countdown' && (
          <span className="three-angle-count">{countdown}</span>
        )}
        {status === 'capturing' && (
          <span className="three-angle-count three-angle-count--small">
            Hold…
          </span>
        )}
      </div>

      <div className="three-angle-progress" aria-hidden="true">
        {POSES.map((item, index) => (
          <span
            key={item.key}
            className={`three-angle-dot${
              index < progress ? ' is-done' : ''
            }${index === poseIndex ? ' is-current' : ''}`}
          >
            {item.key === 'front'
              ? 'Front'
              : item.key === 'left'
                ? 'Left'
                : 'Right'}
          </span>
        ))}
      </div>

      {error && (
        <div className="error-panel" role="alert">
          <strong>We need another go</strong>
          <span>{error}</span>
          <button type="button" className="button button--secondary" onClick={run}>
            <CameraIcon /> Try the three views again
          </button>
        </div>
      )}

      {busy && (
        <p className="form-hint">
          Your photos are read in memory and deleted after scoring.
        </p>
      )}

      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
    </div>
  )
}
