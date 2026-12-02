import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { analyzeScan } from '../api.js'
import { useScan } from '../state/ScanContext.jsx'
import useOnline from '../useOnline.js'
import Dialog from '../components/Dialog.jsx'
import ThreeAngleScan from '../components/ThreeAngleScan.jsx'
import { UploadIcon } from '../components/Icons.jsx'

const CONCERNS = [
  { key: 'acne', label: 'Breakouts' },
  { key: 'hyperpigmentation', label: 'Dark spots' },
  { key: 'dullness', label: 'Dullness' },
  { key: 'anti_aging', label: 'Fine lines' },
  { key: 'barrier_repair', label: 'Barrier support' },
]

const SKIN_TYPES = [
  { value: 'oily', label: 'Oily' },
  { value: 'dry', label: 'Dry' },
  { value: 'combination', label: 'Combination' },
  { value: 'normal', label: 'Normal' },
  { value: 'sensitive', label: 'Sensitive' },
]

const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

export default function Scan() {
  const navigate = useNavigate()
  const online = useOnline()
  const { profile, setProfile, setResult } = useScan()

  const [skinType, setSkinType] = useState(profile.skinType || '')
  const [concerns, setConcerns] = useState(profile.concerns || [])
  const [budget, setBudget] = useState(profile.budget || '')
  const [consent, setConsent] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)

  const fileInputRef = useRef(null)
  const consentButtonRef = useRef(null)

  function toggleConcern(key) {
    setConcerns((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
  }

  function saveProfile() {
    setProfile({ skinType, concerns, budget })
  }

  function startScan() {
    setError(null)
    if (!consent) {
      setError({
        title: 'One more thing',
        message: 'Tick the consent box before we open the camera.',
      })
      return
    }
    if (!online) {
      setError({
        title: 'You are offline',
        message: 'The scan needs a connection. Reconnect and try again.',
      })
      return
    }
    saveProfile()
    setScanning(true)
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    if (!consent) {
      setError({
        title: 'One more thing',
        message: 'Tick the consent box before uploading a photo.',
      })
      return
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError({
        title: 'Unsupported photo',
        message: 'Use a JPEG, PNG or WEBP photo.',
      })
      return
    }
    if (file.size > MAX_BYTES) {
      setError({
        title: 'Photo too large',
        message: 'Use a photo under 8 MB.',
      })
      return
    }
    if (!online) {
      setError({
        title: 'You are offline',
        message: 'The scan needs a connection. Reconnect and try again.',
      })
      return
    }

    setUploading(true)
    saveProfile()
    try {
      const result = await analyzeScan(file)
      setResult({ ...result, fusion_used: false })
      navigate('/preview')
    } catch (scanError) {
      setError({
        title: scanError.retake ? 'Try another photo' : 'Scan failed',
        message:
          scanError.message || 'We could not read that photo. Try another one.',
      })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1>Let's read your skin.</h1>
        <p>
          Three quick angles — front, left, right — become one reading. We
          check the light, then we delete the photos.
        </p>
      </div>

      <div className="notice" role="status">
        <strong>Still learning.</strong> The scan is useful for the routine,
        but its scores are not yet tuned across every skin tone. Use it as a
        guide, not a verdict.
      </div>

      <form
        className="form-card"
        onSubmit={(event) => event.preventDefault()}
        noValidate
      >
        <fieldset className="form-section">
          <legend>A little about you</legend>

          <div className="field">
            <label htmlFor="skin-type">Skin type</label>
            <select
              id="skin-type"
              value={skinType}
              onChange={(event) => setSkinType(event.target.value)}
            >
              <option value="">Choose one</option>
              {SKIN_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="form-section form-section--nested">
            <legend>What bothers you most?</legend>
            <p className="form-hint">
              Pick as many as you like. The routine uses these with the scan.
            </p>
            <div className="choice-grid">
              {CONCERNS.map((concern) => (
                <label className="checkbox-row" key={concern.key}>
                  <input
                    type="checkbox"
                    checked={concerns.includes(concern.key)}
                    onChange={() => toggleConcern(concern.key)}
                  />
                  <span>{concern.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="budget">What can you spend on products?</label>
            <div className="input-with-prefix">
              <span aria-hidden="true">₦</span>
              <input
                id="budget"
                type="number"
                inputMode="numeric"
                min="0"
                step="500"
                placeholder="e.g. 30000"
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
                aria-describedby="budget-hint"
              />
            </div>
            <p className="form-hint" id="budget-hint">
              We fit the real product prices inside this number. The ₦1,500
              recipe fee is separate.
            </p>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Your scan</legend>
          <p className="form-hint">
            Bare skin, hair away from the forehead, glasses off. Even daylight,
            no filter.
          </p>

          <div className="checkbox-row checkbox-row--consent">
            <input
              id="consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <div>
              <label htmlFor="consent">
                I agree to use these photos for this scan. They are deleted
                after scoring.
              </label>{' '}
              <button
                ref={consentButtonRef}
                type="button"
                className="inline-link"
                onClick={() => setConsentOpen(true)}
              >
                How your photos are used
              </button>
            </div>
          </div>

          {scanning ? (
            <ThreeAngleScan
              active={scanning}
              onComplete={(result) => {
                setResult(result)
                setScanning(false)
                navigate('/preview')
              }}
              onCancel={() => setScanning(false)}
            />
          ) : (
            <div className="scan-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={startScan}
                disabled={!consent || !online || uploading}
              >
                Scan my face
              </button>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={!consent || !online || uploading}
              >
                <UploadIcon /> {uploading ? 'Reading…' : 'Upload a photo'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUpload}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
              <p className="form-hint">
                The camera takes the front, left and right views. Upload is a
                single-photo fallback.
              </p>
            </div>
          )}
        </fieldset>

        {error && (
          <div className="error-panel" role="alert">
            <strong>{error.title}</strong>
            <span>{error.message}</span>
          </div>
        )}

        <p className="form-hint">
          Cosmetic guidance, not a diagnosis. If something is painful or
          persistent, see a qualified professional.
        </p>
      </form>

      <Dialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        title="How your photos are used"
        description="Our own scan service reads visible texture, shine and colour from the three views."
        closeLabel="Got it"
        returnFocusRef={consentButtonRef}
      >
        <ul className="dialog-list">
          <li>
            Each image is read in memory and deleted after scoring. We do not
            store the photos.
          </li>
          <li>
            We keep the derived scores, the fused profile and the recipe, not
            the images.
          </li>
          <li>
            We do not use the photos for advertising or send them to a
            third-party face service.
          </li>
          <li>
            You can scan without an account. The recipe unlock is the only paid
            step.
          </li>
        </ul>
      </Dialog>
    </div>
  )
}
