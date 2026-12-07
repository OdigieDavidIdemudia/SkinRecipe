import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BudgetRail from '../components/BudgetRail.jsx'
import Dialog from '../components/Dialog.jsx'
import GuidanceLinks from '../components/GuidanceLinks.jsx'
import Meter from '../components/Meter.jsx'
import SharePanel from '../components/SharePanel.jsx'
import { ArrowRightIcon, CheckIcon } from '../components/Icons.jsx'
import {
  getGuestToken,
  getReferralSummary,
  initializePayment,
  previewBudget,
  saveScanEvent,
  saveSkinTone,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import { readOnboarding, saveOnboarding } from '../lib/onboarding.js'
import {
  readLastScan,
  saveLastScan,
  welcomeBackLine,
} from '../lib/scanHistory.js'
import { pickToneCopy } from '../lib/toneCopy.js'
import { sensitivityLabels } from '../lib/options.js'
import { saveRecipe } from '../lib/recipeStore.js'
import {
  copyCategoryForScan,
  copyOptions,
  pickCopy,
  progressMatchForScan,
} from '../lib/copyBank.js'
import { SCAN_CANNOT, SCAN_CHECKS, topZone } from '../lib/scanReading.js'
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

function poreDescriptionFor(level, zone) {
  const where = zone ? `, most on your ${zone}` : ''
  if (level === 'low') return 'Pores are not prominent in this reading.'
  if (level === 'moderate') return `Pores are slightly visible${where}.`
  if (level === 'high') return `Pores are clearly visible${where}.`
  return 'No pore reading was returned.'
}

// What the user can tell us that the photo cannot show.
const BOTHER_OPTIONS = [
  { key: 'acne', label: 'Breakouts' },
  { key: 'hyperpigmentation', label: 'Dark spots' },
  { key: 'barrier_repair', label: 'Dryness or redness' },
  { key: 'dullness', label: 'Dull or uneven skin' },
  { key: 'anti_aging', label: 'Fine lines' },
]

const PIGMENT_WORDS = {
  none: 'None found',
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
}

const BREAKOUT_WORDS = {
  none: 'None reported',
  mild: 'A few now and then',
  moderate: 'Frequent',
  severe: 'Severe',
}

const TONE_COPY = {
  light: 'bright, even, and beautifully cared for',
  medium: 'warm, even, and beautifully cared for',
  deep: 'rich, even, and beautifully cared for',
}

const TONE_CHOICES = [
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'deep', label: 'Deep' },
]

const BREAKOUT_TEXT = {
  none: 'You did not report breakouts.',
  mild: 'You told us breakouts come and go. The routine stays gentle.',
  moderate:
    'You told us breakouts are frequent. The routine stays gentle; see a dermatologist if it persists.',
  severe: 'Severe breakouts need a dermatologist.',
}

function textureWord(score) {
  if (score >= 70) return 'Relatively smooth'
  if (score >= 55) return 'Slightly uneven'
  return 'Uneven'
}

function textureDescription(score, zone) {
  if (score >= 70) return 'The surface reads as relatively smooth in this light.'
  const where = zone ? `, most on your ${zone}` : ''
  if (score >= 55) return `The surface reads as slightly uneven${where}.`
  return `The surface reads as uneven${where}.`
}

function shineWord(tZone, uZone) {
  if (tZone - uZone >= 0.08) return 'Your T-zone is shinier'
  if (uZone - tZone >= 0.08) return 'Your cheeks are shinier'
  return 'Fairly even'
}

function initialBudget(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return 15000
  return Math.min(100000, Math.max(0, Math.round(amount / 1000) * 1000))
}

export default function Preview() {
  const navigate = useNavigate()
  const { result, profile, setProfile, clear } = useScan()
  const [onboarding] = useState(() => readOnboarding())
  const sensitivities = sensitivityLabels(onboarding.sensitivities)
  if (onboarding.otherSensitivity) {
    sensitivities.push(onboarding.otherSensitivity)
  }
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
  const [referral, setReferral] = useState(null)
  const [humanLine, setHumanLine] = useState('')
  const [toneChoice, setToneChoice] = useState(
    () => onboarding.skinTone || '',
  )
  const [toneEditOpen, setToneEditOpen] = useState(false)
  const [toneLine, setToneLine] = useState('')
  const [previousScan] = useState(() => readLastScan())
  const welcomeBack =
    previousScan?.scan_id === result?.scan_id
      ? ''
      : welcomeBackLine(previousScan)
  const toneBand =
    toneChoice === 'none'
      ? ''
      : toneChoice || result?.tone?.band || ''
  const unlockButtonRef = useRef(null)
  const savedScanRef = useRef('')

  useEffect(() => {
    if (!user) return
    let active = true
    getReferralSummary()
      .then((data) => {
        if (active) setReferral(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    if (!result) {
      setHumanLine('')
      return
    }
    const category = copyCategoryForScan(result, previousScan)
    const progressMatch =
      category === 'progress_improved_delta'
        ? progressMatchForScan(result, previousScan)
        : ''
    setHumanLine(
      pickCopy(
        category,
        copyOptions(user, onboarding.vibe),
        {
          match: progressMatch
            ? (text) => text.includes(progressMatch)
            : undefined,
        },
      ),
    )
  }, [result, user?.uid, user?.name, onboarding.vibe, previousScan])

  useEffect(() => {
    if (!toneBand) {
      setToneLine('')
      return
    }
    setToneLine(pickToneCopy(toneBand, user?.uid))
  }, [toneBand, user?.uid])

  useEffect(() => {
    if (!result?.scan_id) return
    saveLastScan(result)
  }, [result?.scan_id])

  useEffect(() => {
    if (!result?.scan_id || savedScanRef.current === result.scan_id) {
      return
    }
    savedScanRef.current = result.scan_id
    saveScanEvent({ scanId: result.scan_id, scan: result }).catch(() => {})
  }, [result])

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
            skinTone: toneBand,
            concerns: profile?.concerns || [],
            sensitivities:
              profile?.sensitivities || onboarding.sensitivities || [],
            irritationTriggers:
              profile?.irritationTriggers ||
              onboarding.irritationTriggers ||
              [],
            routineBaseline:
              profile?.routineBaseline || onboarding.routineBaseline || '',
            sunExposure: profile?.sunExposure || onboarding.sunExposure || '',
            finishPreference:
              profile?.finishPreference || onboarding.finishPreference || '',
            brandPreferences:
              profile?.brandPreferences ||
              onboarding.brandPreferences ||
              [],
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
  }, [
    budget,
    budgetRefresh,
    onboarding.brandPreferences,
    onboarding.finishPreference,
    onboarding.irritationTriggers,
    onboarding.routineBaseline,
    onboarding.sensitivities,
    onboarding.sunExposure,
    profile?.brandPreferences,
    profile?.finishPreference,
    profile?.irritationTriggers,
    profile?.routineBaseline,
    profile?.sensitivities,
    profile?.skinType,
    profile?.sunExposure,
    profile?.concerns,
    result,
    toneBand,
  ])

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
          <p>Take a quick scan first, then we can build the routine.</p>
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

  const poreWord =
    PORE_WORDS[result.pore_visibility] ||
    result.pore_visibility ||
    'Not available'
  const roughest = topZone(result.region_metrics?.texture)
  const poreZone = topZone(result.region_metrics?.pores)
  const poreDescription = poreDescriptionFor(
    result.pore_visibility,
    poreZone?.label,
  )
  const concerns = profile?.concerns || []

  function toggleBother(key) {
    const next = concerns.includes(key)
      ? concerns.filter((item) => item !== key)
      : [...concerns, key]
    setProfile({ ...(profile || {}), concerns: next })
  }
  const toneText = toneBand
    ? toneLine || TONE_COPY[toneBand]
    : 'We could not read your tone confidently in this light. Which feels closest?'

  const claimedRewards = (referral?.rewards || [])
    .filter(
      (reward) =>
        reward.status === 'CLAIMED' && Number(reward.uses_remaining) > 0,
    )
    .sort(
      (first, second) =>
        (first.reward_type === 'free_recipe' ? 0 : 1) -
          (second.reward_type === 'free_recipe' ? 0 : 1) ||
        Number(second.amount_ngn) - Number(first.amount_ngn),
    )
  const bestReward = claimedRewards[0] || null
  const rewardFree = bestReward?.reward_type === 'free_recipe'
  const rewardDiscount =
    bestReward?.reward_type === 'discount'
      ? Number(bestReward.amount_ngn)
      : 0
  const friendDiscount = Number(referral?.friend_discount_ngn || 0)
  const friendApplied = !rewardFree && friendDiscount > rewardDiscount
  const effectiveDiscount = Math.max(rewardDiscount, friendDiscount)
  const unlockPrice = Math.max(0, 2000 - effectiveDiscount)
  const unclaimedRewards = (referral?.rewards || []).filter(
    (reward) => reward.status === 'READY_TO_CLAIM',
  )
  const starterRoutine = Boolean(budgetResult?.starter)
  const unlockLabel = rewardFree
    ? 'Use my free referral recipe'
    : friendApplied
      ? `Pay ${formatNaira(unlockPrice)} and open my routine`
      : rewardDiscount
        ? `Pay ${formatNaira(unlockPrice)} and open my routine`
        : starterRoutine
          ? 'Pay ₦2,000 for my budget starter'
          : `Pay ${formatNaira(2000)} and open my routine`

  function chooseTone(value) {
    setToneChoice(value)
    setToneEditOpen(false)
    saveOnboarding({ ...readOnboarding(), skinTone: value })
    saveSkinTone(value === 'none' ? '' : value).catch(() => {})
  }

  function requestUnlock() {
    if (firebaseEnabled && !user) {
      openSignIn(() => setPendingUnlock(true), {
        title: 'Save your recipe',
        description: 'Sign in to save your recipe and get your receipt.',
        signInLabel: 'Sign in and unlock',
        signUpLabel: 'Create account and unlock',
      })
      return
    }
    setPayError('')
    setPayOpen(true)
  }

  async function handleUnlock() {
    if (firebaseEnabled && !user) {
      setPayOpen(false)
      openSignIn(() => setPendingUnlock(true), {
        title: 'Save your recipe',
        description: 'Sign in to save your recipe and get your receipt.',
        signInLabel: 'Sign in and unlock',
        signUpLabel: 'Create account and unlock',
      })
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
        skinTone: toneBand,
        gender: profile?.gender || onboarding.gender || '',
        concerns: profile?.concerns || [],
        sensitivities:
          profile?.sensitivities || onboarding.sensitivities || [],
        irritationTriggers:
          profile?.irritationTriggers ||
          onboarding.irritationTriggers ||
          [],
        routineBaseline:
          profile?.routineBaseline || onboarding.routineBaseline || '',
        sunExposure: profile?.sunExposure || onboarding.sunExposure || '',
        finishPreference:
          profile?.finishPreference || onboarding.finishPreference || '',
        brandPreferences:
          profile?.brandPreferences || onboarding.brandPreferences || [],
        humanLine,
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
        <h1>Your skin reading</h1>
        <p>Your scan is complete. The photos are already deleted.</p>
      </div>

      <div className="reading-note">
        <h2>The short version</h2>
        {welcomeBack && <p className="welcome-back">{welcomeBack}</p>}
        <p>{humanLine || result.plain_language_summary}</p>
        <div className="tone-feedback">
          <p className="tone-kicker">Your tone</p>
          <p className="tone-line">
            {toneChoice === 'none'
              ? 'No tone label saved. You can choose one whenever you like.'
              : toneText}
          </p>
          {!toneEditOpen && toneBand && (
            <button
              type="button"
              className="inline-link"
              onClick={() => setToneEditOpen(true)}
            >
              Not quite right?
            </button>
          )}
          {(toneEditOpen || !toneBand) && (
            <div
              className="tone-choices"
              role="group"
              aria-label="Skin tone"
            >
              {TONE_CHOICES.map((choice) => (
                <button
                  key={choice.value}
                  type="button"
                  className={`chip${
                    toneChoice === choice.value ? ' is-selected' : ''
                  }`}
                  aria-pressed={toneChoice === choice.value}
                  onClick={() => chooseTone(choice.value)}
                >
                  {choice.label}
                </button>
              ))}
              <button
                type="button"
                className={`chip${toneChoice === 'none' ? ' is-selected' : ''}`}
                aria-pressed={toneChoice === 'none'}
                onClick={() => chooseTone('none')}
              >
                Prefer not to say
              </button>
            </div>
          )}
        </div>
        {faceMeasure != null && faceMeasure < faceTarget && (
          <p className="form-hint">
            Next time, move a little closer for a clearer reading.
          </p>
        )}
        <div className="meta-row">
          <span className="status status--ready">Scan free</span>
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
          <p>{textureDescription(result.texture_score, roughest?.label)}</p>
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
            {severity === 'severe' && (
              <p className="form-hint">
                Severe or spreading dark patches should be checked by a
                dermatologist.
              </p>
            )}
          </section>

          <section className="finding">
            <h2>Breakouts</h2>
            <p className="finding-word">
              {BREAKOUT_WORDS[profile?.breakouts] ||
                (concerns.includes('acne') ? 'They bother you' : 'Not reported')}
            </p>
            <p>
              {BREAKOUT_TEXT[profile?.breakouts] ||
                (concerns.includes('acne')
                  ? 'You told us breakouts bother you, so the routine includes a step for them and stays gentle.'
                  : 'If breakouts bother you, choose “Breakouts” below so the routine covers them.')}
            </p>
            <p className="form-hint">This comes from what you told us, not the photo.</p>
          </section>

          {sensitivities.length > 0 && (
            <section className="finding">
              <h2>Sensitivities</h2>
              <p className="finding-word">{sensitivities.join(' · ')}</p>
              <p>Patch-test new products and introduce one at a time.</p>
            </section>
          )}
        </div>
      </div>

      <section className="scan-scope" aria-labelledby="scan-scope-title">
        <div className="scan-scope-head">
          <h2 id="scan-scope-title">What this scan checks</h2>
          <span className="scan-scope-tag">Early version</span>
        </div>
        <div className="scan-scope-grid">
          <div>
            <p className="scan-scope-label">Reads from your photos</p>
            <ul className="scan-scope-list scan-scope-list--yes">
              {SCAN_CHECKS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="scan-scope-label">Cannot see yet</p>
            <ul className="scan-scope-list scan-scope-list--no">
              {SCAN_CANNOT.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="form-hint">
          We are still tuning the scan on more skin tones and lighting. Light,
          makeup and filters change the result.
        </p>

        <fieldset className="scan-bother">
          <legend>What bothers you most?</legend>
          <p className="form-hint">
            Tell us, even if the scan did not show it. Your routine below
            updates.
          </p>
          <div className="chip-grid">
            {BOTHER_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={`chip${
                  concerns.includes(option.key) ? ' is-selected' : ''
                }`}
                aria-pressed={concerns.includes(option.key)}
                onClick={() => toggleBother(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <SharePanel
        title="Show a friend your reading"
        lede="The scan is free for them too. Post it on your status or send it to someone who keeps asking what to use."
        message={`SkinRecipe read my skin from 3 photos. Smoothness ${result.texture_score}/100, pores ${poreWord.toLowerCase()}. ${shineWord(tZone, uZone)}. The scan is free. Try yours:`}
      />

      <GuidanceLinks />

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
            : starterRoutine
              ? 'Unlock my starter'
              : 'Unlock my routine'}{' '}
          <ArrowRightIcon />
        </button>
        <Link className="button button--secondary" to="/scan" onClick={clear}>
          Scan again
        </Link>
      </div>

      <p className="form-hint">Cosmetic guidance, not a diagnosis.</p>

      <Dialog
        open={payOpen}
        onOpenChange={setPayOpen}
        title={starterRoutine ? 'Open your starter routine' : 'Open your full routine'}
        description={
          starterRoutine
            ? 'Your budget covers the first two steps. Sunscreen is the next thing to add.'
            : 'Morning and night steps, real products that fit your budget, and a realistic timeline.'
        }
        closeLabel="Not yet"
        returnFocusRef={unlockButtonRef}
      >
        <div className="unlock-box">
          <p>
            {rewardFree ? (
              <>Your referral free recipe covers the unlock.</>
            ) : friendApplied ? (
              <>
                Your <strong>10% friend referral discount</strong> is applied.
                Pay <strong>{formatNaira(unlockPrice)}</strong> to unlock.
              </>
            ) : rewardDiscount ? (
              <>
                Your <strong>{formatNaira(rewardDiscount)}</strong> referral
                discount is applied. Pay{' '}
                <strong>{formatNaira(unlockPrice)}</strong> to unlock.
              </>
            ) : (
              <>
                <strong>{formatNaira(2000)}</strong> unlocks your routine.
              </>
            )}{' '}
            The products are separate and already fit your budget.
          </p>
          {starterRoutine && (
            <p className="unlock-promo">
              Budget starter: sunscreen is missing.
              {budgetResult?.full_minimum_ngn != null && (
                <>
                  {' '}
                  The full routine with SPF starts at{' '}
                  {formatNaira(budgetResult.full_minimum_ngn)}.
                </>
              )}
            </p>
          )}
          {unclaimedRewards.length ? (
            <p className="form-hint">
              You have {unclaimedRewards.length} referral reward
              {unclaimedRewards.length > 1 ? 's' : ''} to claim on{' '}
              <Link to="/recipes#referrals">your rewards page</Link>.
            </p>
          ) : (
            <p className="form-hint">Payment is secure.</p>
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
          {firebaseEnabled && !user?.email
            ? 'You’ll sign in before your recipe opens.'
            : 'Your recipe is saved to this account.'}
        </p>
      </Dialog>
    </div>
  )
}
