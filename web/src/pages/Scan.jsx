import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { analyzeScan } from '../api.js'
import { useScan } from '../state/ScanContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import useOnline from '../useOnline.js'
import Dialog from '../components/Dialog.jsx'
import GuidanceLinks from '../components/GuidanceLinks.jsx'
import ThreeAngleScan from '../components/ThreeAngleScan.jsx'
import { UploadIcon } from '../components/Icons.jsx'
import {
  BREAKOUTS,
  CONCERNS,
  SKIN_TYPES,
  concernsFromGoals,
} from '../lib/options.js'
import { onboardingDone, readOnboarding } from '../lib/onboarding.js'

const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

export default function Scan() {
  const navigate = useNavigate()
  const online = useOnline()
  const { profileLoading } = useAuth()
  const { profile, setProfile, setResult } = useScan()
  const [savedProfile, setSavedProfile] = useState(() => readOnboarding())

  const [skinType, setSkinType] = useState(
    profile.skinType || savedProfile.skinType || '',
  )
  const [concerns, setConcerns] = useState(
    Array.isArray(profile.concerns) && profile.concerns.length
      ? profile.concerns
      : concernsFromGoals(savedProfile.goals),
  )
  const [breakouts, setBreakouts] = useState(profile.breakouts || '')
  const [budget, setBudget] = useState(profile.budget || savedProfile.budget || '')
  const [consent, setConsent] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [referralOpen, setReferralOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)

  const fileInputRef = useRef(null)
  const consentButtonRef = useRef(null)

  useEffect(() => {
    if (profileLoading) return
    if (!onboardingDone()) {
      navigate('/welcome?next=%2Fscan', { replace: true })
    }
  }, [navigate, profileLoading])

  useEffect(() => {
    if (profileLoading) return
    const saved = readOnboarding()
    setSavedProfile(saved)
    setSkinType((current) => current || saved.skinType || '')
    setBudget((current) => current || saved.budget || '')
    setConcerns((current) =>
      current.length ? current : concernsFromGoals(saved.goals),
    )
  }, [profileLoading])

  function toggleConcern(key) {
    setConcerns((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
  }

  function saveProfile() {
    setProfile({
      skinType: skinType === 'unsure' ? '' : skinType,
      gender: profile.gender || savedProfile.gender || '',
      concerns,
      breakouts,
      budget,
      irritationTriggers:
        profile.irritationTriggers || savedProfile.irritationTriggers || [],
      brandPreferences:
        profile.brandPreferences || savedProfile.brandPreferences || [],
      sensitivities:
        profile.sensitivities || savedProfile.sensitivities || [],
      otherSensitivity:
        profile.otherSensitivity || savedProfile.otherSensitivity || '',
      routineBaseline:
        profile.routineBaseline || savedProfile.routineBaseline || '',
      sunExposure: profile.sunExposure || savedProfile.sunExposure || '',
      finishPreference:
        profile.finishPreference || savedProfile.finishPreference || '',
    })
  }

  function needsProfessional() {
    if (breakouts !== 'severe') return false
    setReferralOpen(true)
    return true
  }

  function startScan() {
    setError(null)
    if (needsProfessional()) return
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
    if (needsProfessional()) return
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

  if (profileLoading) {
    return (
      <div className="container">
        <div className="page-header">
          <h1>Checking your profile…</h1>
        </div>
      </div>
    )
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1>Let's read your skin.</h1>
        <p>A quick scan, then a free reading. Your photos are deleted right after.</p>
        <p className="form-hint">
          <Link to="/welcome?edit=1&next=%2Fscan">Edit my skin profile</Link>
        </p>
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
            <label htmlFor="breakouts">How are your breakouts?</label>
            <select
              id="breakouts"
              value={breakouts}
              onChange={(event) => setBreakouts(event.target.value)}
            >
              <option value="">Choose one</option>
              {BREAKOUTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            {breakouts === 'severe' ? (
              <p className="form-hint form-hint--warn">
                Severe or painful breakouts need a dermatologist. We can’t
                safely build a product routine for this.
              </p>
            ) : (
              <p className="form-hint">
                The photo reads texture and dark spots. This answer tells us how
                gentle the routine should be.
              </p>
            )}
          </div>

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
              We fit the real product prices inside this number. The ₦2,000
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
                afterwards.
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
                Start scan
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
                The camera gives the best result. You can also upload one
                photo.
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
        description="Your photos are used only to create your skin reading."
        closeLabel="Got it"
        returnFocusRef={consentButtonRef}
      >
        <ul className="dialog-list">
          <li>Your photos are deleted right after the scan.</li>
          <li>We keep your reading, not your photos.</li>
          <li>We never use your photos for advertising.</li>
          <li>Your scan stays in your account history.</li>
        </ul>
      </Dialog>

      <Dialog
        open={referralOpen}
        onOpenChange={setReferralOpen}
        title="This needs a dermatologist"
        description="Severe or painful breakouts are beyond what a product routine can safely handle."
        closeLabel="Got it"
      >
        <ul className="dialog-list">
          <li>
            Deep, painful spots or scarring should be checked by a
            dermatologist.
          </li>
          <li>
            A dermatologist can decide whether you need prescription treatment.
          </li>
          <li>
            We can still help with a gentle reading, but we won’t build a
            routine for severe breakouts.
          </li>
        </ul>
        <GuidanceLinks note="Public guidance from the AAD and the NHS." />
      </Dialog>
    </div>
  )
}
