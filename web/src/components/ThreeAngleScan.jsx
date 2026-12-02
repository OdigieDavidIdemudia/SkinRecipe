import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { analyzeScan, fuseScans } from '../api.js'
import { pickCopy } from '../lib/copyBank.js'
import { CameraIcon } from './Icons.jsx'

const POSES = [
  {
    key: 'front',
    label: 'Look straight ahead',
    hint: 'Keep your whole face inside the oval.',
    turn: null,
    seconds: 3,
  },
  {
    key: 'left',
    label: 'Turn your head to the left',
    hint: 'About 30°. Keep both eyes in view.',
    turn: 'left',
    seconds: 3,
  },
  {
    key: 'right',
    label: 'Turn your head to the right',
    hint: 'About 30°. Keep both eyes in view.',
    turn: 'right',
    seconds: 3,
  },
]

const POSE_NAMES = {
  front: 'Front',
  left: 'Left',
  right: 'Right',
}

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
  const [flash, setFlash] = useState(false)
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
    for (let attempt = 0; attempt < 60; attempt += 1) {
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
    setCopyLine('')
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
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play().catch(() => {})
      }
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
        await wait(700)
        for (let value = POSES[index].seconds; value > 0; value -= 1) {
          if (token !== runRef.current || cancelledRef.current) return
          setCountdown(value)
          setStatus('countdown')
          await wait(850)
        }
        if (token !== runRef.current || cancelledRef.current) return
        setStatus('capturing')
        const blob = await grabFrame()
        setFlash(true)
        window.setTimeout(() => setFlash(false), 140)
        const file = new File([blob], `skin-${POSES[index].key}.jpg`, {
          type: 'image/jpeg',
        })
        setStatus('reading')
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
    if (!active) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [active])

  useEffect(() => {
    if (status !== 'idle' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [status])

  if (!active) return null

  const pose = POSES[poseIndex]
  const poseName = POSE_NAMES[pose.key]
  const busy = ['requesting', 'fusing', 'done'].includes(status)
  const reading = status === 'reading'
  const stepLabel = reading
    ? `Reading the ${poseName.toLowerCase()} view…`
    : status === 'fusing'
      ? 'Combining the three views…'
      : status === 'requesting'
        ? 'Opening the camera…'
        : pose.label
  const stepHint = reading
    ? 'Checking texture, shine and tone in this light.'
    : status === 'fusing'
      ? 'One profile, then one routine.'
      : status === 'requesting'
        ? 'Your browser may ask for camera permission.'
        : pose.hint

  function cancel() {
    cancelledRef.current = true
    runRef.current += 1
    stopStream()
    onCancel?.()
  }

  return createPortal(
    <div
      className={`scan-capture${flash ? ' is-flashing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Three-angle face scan"
    >
      <div className="scan-capture-viewport">
        <video
          ref={videoRef}
          className="scan-capture-video"
          playsInline
          muted
          autoPlay
          aria-label="Camera preview"
        />
        <div className="scan-capture-shade" aria-hidden="true" />
        <div className="scan-capture-guide" aria-hidden="true">
          <div className="scan-capture-oval">
            {pose.turn && (
              <span className={`scan-capture-turn is-${pose.turn}`}>
                {pose.turn === 'left' ? '←' : '→'}
              </span>
            )}
          </div>
        </div>
        {status === 'countdown' && (
          <span className="scan-capture-count" key={countdown}>
            {countdown}
          </span>
        )}
        {status === 'capturing' && (
          <span className="scan-capture-pill">Hold still…</span>
        )}
        {reading && (
          <span className="scan-capture-pill">
            <span className="scan-capture-spinner" aria-hidden="true" />
            Reading the {poseName.toLowerCase()} view
          </span>
        )}
        {status === 'requesting' && (
          <span className="scan-capture-pill">
            <span className="scan-capture-spinner" aria-hidden="true" />
            Opening the camera
          </span>
        )}
        {status === 'fusing' && (
          <span className="scan-capture-pill">
            <span className="scan-capture-spinner" aria-hidden="true" />
            Combining the three views
          </span>
        )}
        {flash && <span className="scan-capture-flash" aria-hidden="true" />}
      </div>

      <div className="scan-capture-top">
        <span className="scan-capture-brand">
          <span className="scan-capture-dot" aria-hidden="true" />
          Three-angle scan
        </span>
        <button
          type="button"
          className="scan-capture-cancel"
          onClick={cancel}
        >
          Cancel
        </button>
      </div>

      <div className="scan-capture-bottom">
        <div className="scan-capture-steps" aria-hidden="true">
          {POSES.map((item, index) => (
            <span
              key={item.key}
              className={`scan-capture-step${
                index < progress ? ' is-done' : ''
              }${index === poseIndex ? ' is-current' : ''}`}
            >
              <span className="scan-capture-step-num">
                {index < progress ? '✓' : index + 1}
              </span>
              {POSE_NAMES[item.key]}
            </span>
          ))}
        </div>

        <p className="scan-capture-title">{stepLabel}</p>
        <p className="scan-capture-hint">{stepHint}</p>
        {copyLine && !busy && !reading && (
          <p className="scan-capture-copy">{copyLine}</p>
        )}
        {status === 'error' ? (
          <div className="scan-capture-error" role="alert">
            <strong>We need another go</strong>
            <span>{error}</span>
            <div className="scan-capture-error-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={run}
              >
                <CameraIcon /> Try again
              </button>
              <button
                type="button"
                className="button button--secondary"
                onClick={cancel}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="scan-capture-note">
            Your photos are read in memory and deleted after scoring.
          </p>
        )}
      </div>

      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
    </div>,
    document.body,
  )
}
