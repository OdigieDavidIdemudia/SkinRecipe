import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { analyzePose, analyzeScan, fuseScans } from '../api.js'
import { pickCopy, copyOptions } from '../lib/copyBank.js'
import { readOnboarding } from '../lib/onboarding.js'
import { useAuth } from '../state/AuthContext.jsx'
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
    label: 'Turn left',
    hint: 'Turn until your right cheek is mostly visible.',
    turn: 'left',
    seconds: 3,
  },
  {
    key: 'right',
    label: 'Turn right',
    hint: 'Turn until your left cheek is mostly visible.',
    turn: 'right',
    seconds: 3,
  },
]

const POSE_NAMES = {
  front: 'Look ahead',
  left: 'Turn left',
  right: 'Turn right',
}

const POSE_TARGETS = {
  front: { min: -14, max: 14 },
  left: { min: -48, max: -12 },
  right: { min: 12, max: 48 },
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

function poseFeedback(key, yaw) {
  const target = POSE_TARGETS[key] || POSE_TARGETS.front

  if (yaw >= target.min && yaw <= target.max) {
    return { ready: true, message: 'Hold still — that’s the angle' }
  }

  if (key === 'left') {
    return {
      ready: false,
      message: yaw > target.max ? 'Turn a little more left' : 'Ease back a little',
    }
  }
  if (key === 'right') {
    return {
      ready: false,
      message: yaw < target.min ? 'Turn a little more right' : 'Ease back a little',
    }
  }

  return {
    ready: false,
    message: yaw < target.min ? 'Turn slightly right' : 'Turn slightly left',
  }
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
  const { user } = useAuth()
  const [liveCopy, setLiveCopy] = useState('')
  const [status, setStatus] = useState('idle')
  const [poseIndex, setPoseIndex] = useState(0)
  const [countdown, setCountdown] = useState(3)
  const [progress, setProgress] = useState(0)
  const [poseStatus, setPoseStatus] = useState('checking')
  const [poseMessage, setPoseMessage] = useState('Finding your face…')
  const [poseStuck, setPoseStuck] = useState(false)
  const [flash, setFlash] = useState(false)
  const [error, setError] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const cancelledRef = useRef(false)
  const runRef = useRef(0)
  // Successful views stay here across retries. Only the derived scan JSON is
  // kept; the captured photo is discarded after scoring.
  const collectedRef = useRef([])
  const skipPoseRef = useRef(false)

  useEffect(() => {
    if (!active) {
      setLiveCopy('')
      return
    }
    setLiveCopy(
      pickCopy(
        'live_scan_in_progress',
        copyOptions(user, readOnboarding().vibe),
      ),
    )
  }, [active, user?.uid])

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

  async function readPose(key) {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video?.videoWidth || !canvas) return null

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

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.7),
    )
    if (!blob) return null
    return analyzePose(blob, key)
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

  async function checkPose(token, key) {
    try {
      const data = await readPose(key)
      if (token !== runRef.current) return null
      if (!data) return null
      if (!data.face_detected) {
        setPoseStatus('noface')
        setPoseMessage('Move your face into the oval')
        return false
      }
      const feedback = poseFeedback(key, Number(data.yaw_degrees ?? 0))
      setPoseStatus(feedback.ready ? 'ready' : 'turn')
      setPoseMessage(feedback.message)
      return feedback.ready
    } catch {
      if (token !== runRef.current) return null
      setPoseStatus('error')
      setPoseMessage('Keep still — we’ll take it in a moment')
      return 'error'
    }
  }

  async function waitForPose(token, key) {
    let failures = 0
    while (token === runRef.current && !cancelledRef.current) {
      if (skipPoseRef.current) return true
      const result = await checkPose(token, key)
      if (result === true) return true
      if (result === 'error') {
        failures += 1
        if (failures >= 2) return true
      }
      await wait(550)
    }
    return false
  }

  async function runCountdown(token, index) {
    setStatus('countdown')
    for (let value = POSES[index].seconds; value > 0; value -= 1) {
      if (token !== runRef.current || cancelledRef.current) return false
      setCountdown(value)
      await wait(850)
      if (value === 2 && !skipPoseRef.current) {
        const first = await checkPose(token, POSES[index].key)
        if (first === false) {
          await wait(350)
          const second = await checkPose(token, POSES[index].key)
          if (second === false) return false
        }
      }
    }
    return true
  }

  async function finishFusion(token) {
    setStatus('fusing')
    try {
      const fused = await fuseScans(collectedRef.current)
      if (token !== runRef.current) return
      stopStream()
      setStatus('done')
      onComplete?.(mergeViews(collectedRef.current, fused))
    } catch (fusionError) {
      if (token !== runRef.current) return
      stopStream()
      setStatus('error')
      setError(
        fusionError.message ||
          'We could not finish the scan. Try again in even light.',
      )
    }
  }

  async function run() {
    const token = ++runRef.current
    cancelledRef.current = false
    skipPoseRef.current = false
    setError('')
    setPoseStatus('checking')
    setPoseMessage('Finding your face…')

    const existing = collectedRef.current
    const pending = POSES.map((pose, index) => ({ pose, index })).filter(
      ({ pose }) => !existing.some((view) => view.pose === pose.key),
    )
    setProgress(existing.length)
    setPoseIndex(pending[0]?.index ?? 0)

    // Every view is already scored. Retry only the fusion step.
    if (pending.length === 0) {
      await finishFusion(token)
      return
    }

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
      setStatus('aligning')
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

      for (const { pose, index } of pending) {
        if (token !== runRef.current || cancelledRef.current) return
        setPoseIndex(index)
        setProgress(collectedRef.current.length)

        let captured = false
        while (!captured) {
          if (token !== runRef.current || cancelledRef.current) return
          setStatus('aligning')
          setPoseStatus('checking')
          setPoseMessage('Finding your face…')
          const aligned = await waitForPose(token, pose.key)
          if (!aligned) return

          const countdownOk = await runCountdown(token, index)
          if (!countdownOk) {
            setStatus('aligning')
            await wait(300)
            continue
          }

          setStatus('capturing')
          const blob = await grabFrame()
          setFlash(true)
          window.setTimeout(() => setFlash(false), 140)
          const file = new File([blob], `skin-${pose.key}.jpg`, {
            type: 'image/jpeg',
          })
          setStatus('reading')
          const scan = await analyzeScan(file)
          if (token !== runRef.current) return
          collectedRef.current.push({ pose: pose.key, scan })
          skipPoseRef.current = false
          setProgress(collectedRef.current.length)
          captured = true
        }
      }

      await finishFusion(token)
    } catch (scanError) {
      if (token !== runRef.current) return
      stopStream()
      setProgress(collectedRef.current.length)
      setStatus('error')
      setError(
        scanError.message ||
          'We could not finish the scan. Try again in even light.',
      )
    }
  }

  useEffect(() => {
    if (!active) {
      cancelledRef.current = true
      runRef.current += 1
      stopStream()
      collectedRef.current = []
      setStatus('idle')
      return undefined
    }
    run()
    return () => {
      cancelledRef.current = true
      runRef.current += 1
      stopStream()
      collectedRef.current = []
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
    if (status !== 'aligning') {
      setPoseStuck(false)
      return undefined
    }
    const timer = window.setTimeout(() => setPoseStuck(true), 8000)
    return () => window.clearTimeout(timer)
  }, [status, poseIndex])

  useEffect(() => {
    if (status !== 'idle' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [status])

  if (!active) return null

  const pose = POSES[poseIndex]
  const poseName = POSE_NAMES[pose.key]
  const savedViews = collectedRef.current.map(
    (view) => POSE_NAMES[view.pose],
  )
  const nextMissing = POSES.find(
    (item) =>
      !collectedRef.current.some((view) => view.pose === item.key),
  )
  const reading = status === 'reading'
  const aligning = status === 'aligning'
  const stepLabel = reading
    ? `Checking the ${poseName.toLowerCase()} photo…`
    : status === 'fusing'
      ? 'Putting your reading together…'
      : status === 'requesting'
        ? 'Opening the camera…'
        : pose.label
  const stepHint = reading
    ? 'This only takes a moment.'
    : status === 'fusing'
      ? 'One quick reading.'
      : status === 'requesting'
        ? 'Your browser may ask for camera permission.'
        : aligning || status === 'countdown'
          ? poseMessage
          : pose.hint

  function cancel() {
    cancelledRef.current = true
    runRef.current += 1
    stopStream()
    collectedRef.current = []
    onCancel?.()
  }

  function startOver() {
    collectedRef.current = []
    setProgress(0)
    run()
  }

  function takeAnyway() {
    skipPoseRef.current = true
    setPoseStuck(false)
    setPoseMessage('Taking it now — hold still')
  }

  return createPortal(
    <div
      className={`scan-capture${flash ? ' is-flashing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Skin scan"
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
          <div className={`scan-capture-oval is-${poseStatus}`}>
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
            Checking your photo
          </span>
        )}
        {status === 'requesting' && (
          <span className="scan-capture-pill">
            <span className="scan-capture-spinner" aria-hidden="true" />
            Opening the camera
          </span>
        )}
        {liveCopy && status !== 'requesting' && (
          <p className="scan-live-copy">{liveCopy}</p>
        )}
        {status === 'fusing' && (
          <span className="scan-capture-pill">
            <span className="scan-capture-spinner" aria-hidden="true" />
            Putting your reading together
          </span>
        )}
        {flash && <span className="scan-capture-flash" aria-hidden="true" />}
      </div>

      <div className="scan-capture-top">
        <span className="scan-capture-brand">
          <span className="scan-capture-dot" aria-hidden="true" />
          Skin scan
        </span>
        <button type="button" className="scan-capture-cancel" onClick={cancel}>
          Cancel
        </button>
      </div>

      <div className="scan-capture-bottom">
        <div className="scan-capture-steps" aria-hidden="true">
          {POSES.map((item, index) => {
            const done = collectedRef.current.some(
              (view) => view.pose === item.key,
            )
            return (
              <span
                key={item.key}
                className={`scan-capture-step${done ? ' is-done' : ''}${
                  index === poseIndex ? ' is-current' : ''
                }`}
              >
                <span className="scan-capture-step-num">
                  {done ? '✓' : index + 1}
                </span>
                {POSE_NAMES[item.key]}
              </span>
            )
          })}
        </div>

        <p className="scan-capture-title">{stepLabel}</p>
        <p className="scan-capture-hint">{stepHint}</p>
        {aligning && poseStuck && (
          <button
            type="button"
            className="scan-capture-anyway"
            onClick={takeAnyway}
          >
            Having trouble? Take it anyway
          </button>
        )}
        {status === 'error' ? (
          <div className="scan-capture-error" role="alert">
            <strong>We need another go</strong>
            <span>{error}</span>
            {savedViews.length > 0 && (
              <p className="scan-capture-note">
                {progress} of 3 saved: {savedViews.join(' · ')}.{' '}
                {nextMissing
                  ? `We’ll continue from ${POSE_NAMES[nextMissing.key].toLowerCase()}.`
                  : 'All three are saved, so we only need to build the reading again.'}
              </p>
            )}
            <div className="scan-capture-error-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={run}
              >
                <CameraIcon />{' '}
                {nextMissing
                  ? `Continue from ${POSE_NAMES[nextMissing.key].toLowerCase()}`
                  : 'Try again'}
              </button>
              {savedViews.length > 0 && (
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={startOver}
                >
                  Start over
                </button>
              )}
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
          <p className="scan-capture-note">Your photos are deleted after the scan.</p>
        )}
      </div>

      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
    </div>,
    document.body,
  )
}
