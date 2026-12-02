import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BudgetRail from '../components/BudgetRail.jsx'
import Dialog from '../components/Dialog.jsx'
import Meter from '../components/Meter.jsx'
import { ArrowRightIcon, CheckIcon } from '../components/Icons.jsx'
import {
  getGuestToken,
  getPromo,
  initializePayment,
  previewBudget,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import { saveRecipe } from '../lib/recipeStore.js'
import {
  copyCategoryForScan,
  copyOptions,
  pickCopy,
} from '../lib/copyBank.js'
import { useScan } from '../state/ScanContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { useAuthDialog } from '../state/AuthDialogContext.jsx'

const ZONE_LABELS = {
  forehead: 'forehead',
  left_cheek: 'left cheek',
  right_cheek: 'right cheek',
  nose: 'nose',
  chin: 'chin',
}

const PORE_WORDS = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
}

const PORE_DESCRIPTIONS = {
  low: 'Pores are not prominent in this reading.',
  moderate: 'Pores are slightly visible around the nose and inner cheeks.',
  high: 'Pores are clearly visible around the nose and inner cheeks.',
}

const PIGMENT_WORDS = {
  none: 'None found',
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
}

function textureWord(score) {
  if (score >= 70) return 'Relatively smooth'
  if (score >= 55) return 'Slightly uneven'
  return 'Uneven'
}

function textureDescription(score) {
  if (score >= 70) return 'The surface reads as relatively smooth in this light.'
  if (score >= 55) return 'The surface reads as slightly uneven in this light.'
  return 'The surface reads as uneven in this light.'
}

function shineWord(tZone, uZone) {
  if (tZone - uZone >= 0.08) return 'Your T-zone is shinier'
  if (uZone - tZone >= 0.08) return 'Your cheeks are shinier'
  return 'Fairly even'
}

function initialBudget(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return 30000
  return Math.min(100000, Math.max(0, Math.round(amount / 1000) * 1000))
}

function friendlyBasis(item) {
  if (item.startsWith('T-zone, pores')) {
    return 'Texture, pores and T-zone from the front view'
  }
  if (item.startsWith('Right cheek assessed')) {
    return 'Right cheek checked on the left turn'
  }
  if (item.startsWith('Left cheek assessed')) {
    return 'Left cheek checked on the right turn'
  }
  if (item.startsWith('Right cheek from')) {
    return 'Right cheek from the left turn'
  }
  if (item.startsWith('Left cheek from')) {
    return 'Left cheek from the right turn'
  }
  if (item.startsWith('Central pigment from the front')) {
    return 'Forehead, nose and chin from the front view'
  }
  if (item.startsWith('Central pigment from the left')) {
    return 'Central pigment from the left turn'
  }
  if (item.startsWith('Central pigment from the right')) {
    return 'Central pigment from the right turn'
  }
  if (item.startsWith('Pigment not assessed')) {
    return "Dark spots couldn't be read in this light"
  }
  return item
}

export default function Preview() {
  const navigate = useNavigate()
  const { result, profile, clear } = useScan()
  const { user, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()
  const [budget, setBudget] = useState(() => initialBudget(profile?.budget))
  const [budgetResult, setBudgetResult] = useState(null)
  const [budgetLoading, setBudgetLoading] = useState(true)
  const [budgetError, setBudgetError] = useState('')
  const [budgetRefresh, setBudgetRefresh] = useState(0)
  const [payOpen, setPayOpen] = useState(false)
  const [paying, setPaying] = useState(false)
  const [payError, setPayError] = useState('')
  const [pendingUnlock, setPendingUnlock] = useState(false)
  const [promo, setPromo] = useState(null)
  const [humanLine, setHumanLine] = useState('')
  const unlockButtonRef = useRef(null)

  useEffect(() => {
    getPromo().then(setPromo)
  }, [])

  useEffect(() => {
    if (!result) {
      setHumanLine('')
      return
    }
    setHumanLine(
      pickCopy(copyCategoryForScan(result), copyOptions(user)),
    )
  }, [result, user?.uid, user?.name])

  useEffect(() => {
    if (!result) return undefined

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setBudgetLoading(true)
      setBudgetError('')
      try {
        const data = await previewBudget(
          {
            skinType: profile?.skinType,
            concerns: profile?.concerns || [],
            budget,
            scan: result,
          },
          false,
          controller.signal,
        )
        setBudgetResult(data)
      } catch (error) {
        if (error.name !== 'AbortError') {
          setBudgetError(error.message)
          setBudgetResult(null)
        }
      } finally {
        if (!controller.signal.aborted) setBudgetLoading(false)
      }
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [budget, budgetRefresh, profile?.skinType, profile?.concerns, result])

  useEffect(() => {
    if (!pendingUnlock || !user) return
    setPendingUnlock(false)
    setPayOpen(true)
    handleUnlock()
    // handleUnlock is read from the render where the signed-in user exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingUnlock, user])

  if (!result) {
    return (
      <div className="container preview-wrap">
        <div className="page-header">
          <h1>No reading yet</h1>
          <p>Take the three-angle scan first, then we can build the routine.</p>
        </div>
        <Link className="button button--primary" to="/scan">
          Scan my skin <ArrowRightIcon />
        </Link>
      </div>
    )
  }

  const tZone = result.oiliness_zones?.t_zone_shine_index ?? 0
  const uZone = result.oiliness_zones?.u_zone_shine_index ?? 0
  const severity = result.hyperpigmentation_flags?.severity || 'none'
  const pigmentAssessed =
    result.hyperpigmentation_flags?.pigment_assessed !== false
  const pigmentWord = pigmentAssessed
    ? PIGMENT_WORDS[severity] || severity
    : 'Not assessed this time'
  const affected = (
    result.hyperpigmentation_flags?.affected_zones || []
  ).map((zone) => ZONE_LABELS[zone] || zone)
  const missing = (
    result.hyperpigmentation_flags?.pigment_coverage?.unassessed_zones || []
  ).map((zone) => ZONE_LABELS[zone] || zone)
  const faceMeasure = result.face_span ?? result.face_ratio
  const faceTarget = result.face_span != null ? 0.22 : 0.18
  const scannedAt = new Date(result.created_at)
  const timeLabel = Number.isNaN(scannedAt.getTime())
    ? null
    : new Intl.DateTimeFormat('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(scannedAt)

  const poreWord =
    PORE_WORDS[result.pore_visibility] ||
    result.pore_visibility ||
    'Not available'
  const poreDescription =
    PORE_DESCRIPTIONS[result.pore_visibility] ||
    'No pore reading was returned.'

  const freePromo = Number(promo?.remaining) > 0
  const unlockLabel =
    promo == null
      ? 'Open my routine'
      : freePromo
        ? 'Claim a free launch recipe'
        : `Pay ${formatNaira(1500)} and open my routine`

  function requestUnlock() {
    if (firebaseEnabled && !user) {
      openSignIn(() => setPendingUnlock(true))
      return
    }
    setPayError('')
    setPayOpen(true)
  }

  async function handleUnlock() {
    if (firebaseEnabled && !user) {
      setPayOpen(false)
      openSignIn(() => setPendingUnlock(true))
      return
    }
    setPaying(true)
    setPayError('')
    try {
      const token = getGuestToken()
      if (!token) throw new Error('Your session expired. Scan again.')
      const data = await initializePayment({
        guestToken: token,
        budget,
        skinType: profile?.skinType,
        concerns: profile?.concerns || [],
        scan: result,
      })
      if (data.status === 'free' || data.status === 'demo') {
        saveRecipe({
          recipeId: data.recipe_id,
          recipe: data.recipe,
          status: data.status,
          uid: user?.uid,
          humanLine,
        })
        setPayOpen(false)
        navigate('/recipe')
        return
      }
      if (data.authorization_url) {
        window.location.assign(data.authorization_url)
        return
      }
      throw new Error(data.message || 'We could not start the payment.')
    } catch (error) {
      setPayError(error.message || 'We could not start the payment.')
    } finally {
      setPaying(false)
    }
  }

  return (
    <div className="container preview-wrap">
      <div className="page-header">
        <h1>What your skin is telling us</h1>
        <p>
          {result.fusion_used
            ? 'One reading from the front, left and right views. The photos are already deleted.'
            : 'Read from one photo. The image is already deleted.'}
        </p>
      </div>

      <div className="notice" role="status">
        <strong>Still learning.</strong> These readings come from a scan that is
        not yet tuned across every skin tone. Use this screen as a guide, not a
        verdict.
      </div>

      {result.fusion_used && result.fusion_basis?.length > 0 && (
        <div className="reading-fusion">
          <strong>Read from three angles</strong>
          <div className="reading-fusion-chips">
            {result.fusion_basis.map((item) => (
              <span key={item}>{friendlyBasis(item)}</span>
            ))}
          </div>
        </div>
      )}

      <div className="reading-note">
        <h2>The short version</h2>
        <p>{humanLine || result.plain_language_summary}</p>
        {faceMeasure != null && faceMeasure < faceTarget && (
          <p className="form-hint">
            The face filled {Math.round(faceMeasure * 100)}% of the frame. A
            closer photo gives a more reliable reading.
          </p>
        )}
        <div className="meta-row">
          <span className="status status--ready">Free reading</span>
          {timeLabel && <span>Read {timeLabel}</span>}
          <span className="meta-with-icon">
            <CheckIcon /> Photos deleted
          </span>
        </div>
      </div>

      <div className="reading-sheet">
        <div className="reading-lead">
          <p className="reading-label">Smoothness</p>
          <p className="reading-score">
            {result.texture_score}
            <span>/ 100</span>
          </p>
          <p className="reading-word">{textureWord(result.texture_score)}</p>
          <Meter value={result.texture_score} label="Smoothness score" />
          <p>{textureDescription(result.texture_score)}</p>
        </div>

        <div className="reading-findings">
          <section className="finding">
            <h2>Pores</h2>
            <p className="finding-word">{poreWord}</p>
            <p>{poreDescription}</p>
          </section>

          <section className="finding">
            <h2>Shine</h2>
            <p className="finding-word">{shineWord(tZone, uZone)}</p>
            <div className="meter-label">
              <span>T-zone</span>
              <span>{Math.round(tZone * 100)} / 100</span>
            </div>
            <Meter value={Math.round(tZone * 100)} label="T-zone shine" />
            <div className="meter-label">
              <span>Cheeks and chin</span>
              <span>{Math.round(uZone * 100)} / 100</span>
            </div>
            <Meter value={Math.round(uZone * 100)} label="Cheek shine" />
            <p>
              Higher means more light bouncing off the skin. The T-zone is the
              forehead and nose; the rest is the cheeks and chin.
            </p>
          </section>

          <section className="finding">
            <h2>Dark spots</h2>
            <p className="finding-word">{pigmentWord}</p>
            <p>
              {!pigmentAssessed
                ? 'The light was uneven, so we did not read dark spots this time. Try again in even, front-facing light.'
                : affected.length
                  ? `Something showed on the ${affected.join(', ')}.`
                  : 'No clear clusters showed in the areas we could check.'}
            </p>
            {missing.length > 0 && pigmentAssessed && (
              <p className="form-hint">
                We could not check the {missing.join(' and ')} in this light.
              </p>
            )}
            <p>
              Colour changes with light and camera processing. This is an
              observation, not a diagnosis.
            </p>
          </section>
        </div>
      </div>

      <BudgetRail
        budget={budget}
        onBudgetChange={setBudget}
        result={budgetResult}
        loading={budgetLoading}
        error={budgetError}
        onRetry={() => setBudgetRefresh((value) => value + 1)}
      />

      <div className="preview-actions">
        <button
          ref={unlockButtonRef}
          type="button"
          className="button button--primary"
          onClick={requestUnlock}
          disabled={budgetLoading || !budgetResult?.feasible}
        >
          {firebaseEnabled && !user
            ? 'Sign in to unlock'
            : 'Unlock my routine'}{' '}
          <ArrowRightIcon />
        </button>
        <Link className="button button--secondary" to="/scan" onClick={clear}>
          Scan again
        </Link>
      </div>

      <Dialog
        open={payOpen}
        onOpenChange={setPayOpen}
        title="Open your full routine"
        description="The routine has the morning and night steps, the products that fit your budget, and a realistic timeline."
        closeLabel="Not yet"
        returnFocusRef={unlockButtonRef}
      >
        <div className="unlock-box">
          <p>
            <strong>{formatNaira(1500)}</strong> unlocks the recipe. The
            products are paid separately, and the budget already fits their
            prices.
          </p>
          {freePromo ? (
            <p className="unlock-promo">
              <strong>{promo.remaining}</strong> free launch recipes are still
              available. Yours would be free.
            </p>
          ) : (
            <p className="form-hint">
              The launch promo has ended. Payment is handled by Paystack.
            </p>
          )}
          {user?.email && (
            <p className="form-hint">Signed in as {user.email}.</p>
          )}
        </div>

        {payError && (
          <div className="error-panel" role="alert">
            <strong>We could not open the routine</strong>
            <span>{payError}</span>
          </div>
        )}

        <button
          type="button"
          className="button button--primary"
          onClick={handleUnlock}
          disabled={paying || !budgetResult?.feasible}
        >
          {paying ? 'Opening…' : unlockLabel}
        </button>
        <p className="form-hint">
          {firebaseEnabled
            ? user?.email
              ? `Signed in as ${user.email}. Your recipe is saved to this account.`
              : 'You will sign in before the recipe opens.'
            : 'Local preview: accounts are not configured in this build.'}
        </p>
      </Dialog>
    </div>
  )
}
