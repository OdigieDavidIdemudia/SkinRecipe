import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getReferralSummary, lookupRecipe } from '../api.js'
import GuidanceLinks from '../components/GuidanceLinks.jsx'
import SharePanel from '../components/SharePanel.jsx'
import ReminderCard from '../components/ReminderCard.jsx'
import { clearRecipe, readRecipe, saveRecipe } from '../lib/recipeStore.js'
import {
  copyCategoryForRecipe,
  copyOptions,
  pickCopy,
} from '../lib/copyBank.js'
import { useAuth } from '../state/AuthContext.jsx'
import { useAuthDialog } from '../state/AuthDialogContext.jsx'
import { useScan } from '../state/ScanContext.jsx'
import { formatNaira } from '../lib/format.js'
import { readOnboarding } from '../lib/onboarding.js'
import { consultationLabels, sensitivityLabels } from '../lib/options.js'
import { downloadRecipePdf } from '../lib/recipePdf.js'
import {
  clearBought,
  markBought,
  readPurchases,
  refillInfo,
} from '../lib/purchases.js'
import { ArrowRightIcon, CheckIcon } from '../components/Icons.jsx'

const SKIN_LABELS = {
  oily: 'oily',
  dry: 'dry',
  combination: 'combination',
  normal: 'normal',
  sensitive: 'sensitive',
}

function refillLabel(entry) {
  const info = refillInfo(entry)
  if (!info) return ''
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(
    info.refill,
  )
}

// Only allow https buy links from stores we have checked.
const BUY_HOSTS = ['jmia.io', 'www.jumia.com.ng', 'jumia.com.ng']

function safeBuyUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && BUY_HOSTS.includes(url.hostname)
      ? url.toString()
      : ''
  } catch {
    return ''
  }
}

function StepList({ steps }) {
  return (
    <ol className="recipe-steps">
      {steps.map((step) => (
        <li key={`${step.slot}-${step.step}`}>
          <span className="recipe-step-number">{step.step}</span>
          <div>
            <span className="recipe-step-label">{step.label}</span>
            <strong>{step.product}</strong>
            <p>{step.instruction}</p>
            <span className="recipe-step-frequency">{step.frequency}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function Recipe() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, loading: authLoading, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()
  const { profile } = useScan()
  const [onboarding] = useState(() => readOnboarding())
  const sensitivities = sensitivityLabels(onboarding.sensitivities)
  if (onboarding.otherSensitivity) {
    sensitivities.push(onboarding.otherSensitivity)
  }
  const [bundle, setBundle] = useState(() => {
    const cached = readRecipe()
    const requestedId = params.get('id')
    if (cached && requestedId && cached.recipeId !== requestedId) return null
    return cached
  })
  const [humanLine, setHumanLine] = useState('')
  const [loading, setLoading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [badge, setBadge] = useState(null)
  const [purchases, setPurchases] = useState(() => readPurchases(null))

  useEffect(() => {
    setPurchases(readPurchases(user?.uid))
  }, [user?.uid])

  const recipeId = params.get('id')
  const status = bundle?.status || 'paid'
  const recipe = bundle?.recipe

  useEffect(() => {
    if (!recipe) {
      setHumanLine('')
      return
    }
    if (bundle?.humanLine) {
      setHumanLine(bundle.humanLine)
      return
    }
    setHumanLine(
      pickCopy(
        copyCategoryForRecipe(recipe),
        copyOptions(user, onboarding.vibe),
      ),
    )
  }, [recipe, bundle?.humanLine, user?.uid, user?.name, onboarding.vibe])

  useEffect(() => {
    if (!bundle) return
    if (bundle.uid && user?.uid && bundle.uid !== user.uid) {
      clearRecipe()
      setBundle(null)
    }
  }, [bundle, user])

  useEffect(() => {
    if (!user) return
    let active = true
    getReferralSummary()
      .then((data) => {
        if (active) setBadge(data.badge)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    // A recipe opened from My Recipes must come from the API, not a stale
    // session copy from an older unlock.
    if (!recipeId || authLoading) return
    if (firebaseEnabled && !user) return
    setBundle(null)
    setError('')
    setLoading(true)
    lookupRecipe(recipeId)
      .then((data) => {
        const next = {
          recipeId,
          recipe: data.recipe,
          status: data.status,
          uid: user?.uid,
        }
        saveRecipe(next)
        setBundle(next)
      })
      .catch((lookupError) => setError(lookupError.message))
      .finally(() => setLoading(false))
  }, [authLoading, firebaseEnabled, recipeId, user])

  if (loading) {
    return (
      <div className="container">
        <div className="page-header">
          <h1>Opening your routine…</h1>
        </div>
      </div>
    )
  }

  if (!recipe) {
    return (
      <div className="container preview-wrap">
        <div className="page-header">
          <h1>No routine yet</h1>
          <p>
            Scan your skin, choose a budget, then unlock the routine that fits.
          </p>
        </div>
        {error && (
          <div className="error-panel" role="alert">
            <strong>We could not open that routine</strong>
            <span>{error}</span>
          </div>
        )}
        {firebaseEnabled && !user && recipeId ? (
          <button
            type="button"
            className="button button--primary"
            onClick={() =>
              openSignIn(undefined, {
                title: 'Sign in to open this recipe',
                description: 'Use the same account you paid with.',
              })
            }
          >
            Sign in to open this recipe
          </button>
        ) : (
          <Link className="button button--primary" to="/scan">
            Scan my skin <ArrowRightIcon />
          </Link>
        )}
      </div>
    )
  }

  const plan = recipe.plan || { am: [], pm: [] }
  const totals = recipe.totals || {}
  const timeline = recipe.timeline
  const products = recipe.products || []
  const free = status === 'free'
  const productsSubtotal = totals.discounted_ngn
  const savings = Number(totals.savings_ngn) || 0
  const totalToStart = free ? productsSubtotal : totals.due_today_ngn
  const linkedProducts = products.filter((product) =>
    safeBuyUrl(product.buy_url),
  )
  const hasOnlyOfficialStores =
    linkedProducts.length > 0 &&
    linkedProducts.every(
      (product) => product.vendor_type === 'official_store',
    )
  const firstName =
    onboarding.name?.trim().split(' ')[0] ||
    user?.name?.split(' ')[0] ||
    'there'
  const breakouts = profile?.breakouts
  const tailoredTo = consultationLabels({
    sunExposure: profile?.sunExposure || onboarding.sunExposure,
    routineBaseline:
      profile?.routineBaseline || onboarding.routineBaseline,
    finishPreference:
      profile?.finishPreference || onboarding.finishPreference,
  })

  async function handleDownloadPdf() {
    setDownloading(true)
    try {
      await downloadRecipePdf({
        recipe,
        humanLine,
        name: firstName,
        tailoredTo,
        free,
        badge,
      })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="container recipe-page">
      <div className="recipe-hero">
        <div>
          <p className="recipe-kicker">
            {recipe.starter
              ? 'Budget starter routine'
              : free
                ? 'Free recipe'
                : 'Your unlocked routine'}
          </p>
          <h1>Your SkinRecipe</h1>
          <p className="recipe-lede">
            Built for{' '}
            {SKIN_LABELS[recipe.reconciled_skin_type] ||
              'your skin'}{' '}
            and a budget of {formatNaira(recipe.budget_ngn)}. Morning, night,
            and a plan you can keep.
          </p>
          <p className="recipe-welcome">
            Hey {firstName}, here’s how we’d care for your skin, step by step.
          </p>
          {humanLine && <p className="recipe-human">{humanLine}</p>}
          {tailoredTo.length > 0 && (
            <p className="recipe-consultation">
              <strong>Tailored to you:</strong> {tailoredTo.join(' · ')}
            </p>
          )}
          {breakouts && breakouts !== 'none' && (
            <p className="recipe-note">
              You told us about breakouts, so this routine stays gentle. If
              they persist, see a dermatologist.
            </p>
          )}
          {sensitivities.length > 0 && (
            <p className="recipe-note">
              You flagged sensitivity to {sensitivities.join(', ')}. Patch-test
              new products and introduce one at a time.
            </p>
          )}
        </div>
        <span className={`status ${free ? 'status--ready' : 'status--scan'}`}>
          {free ? 'Free' : 'Unlocked'}
        </span>
      </div>

      {recipe.treatment_reason && (
        <p className="recipe-reason">{recipe.treatment_reason}</p>
      )}

      {recipe.season === 'harmattan' && recipe.season_notes?.length > 0 && (
        <section className="season-card" aria-labelledby="season-title">
          <div className="season-card-head">
            <h2 id="season-title">Harmattan tweak</h2>
            <span>November to February</span>
          </div>
          <p>
            The dry, dusty air pulls water out of your skin, so this routine
            adjusts for the season.
          </p>
          <ul>
            {recipe.season_notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      {recipe.starter && (
        <div className="recipe-starter" role="status">
          <strong>Budget starter routine</strong>
          <p>
            Your budget covers the first steps. Sunscreen is missing from this
            routine, so add SPF 30+ as soon as you can. Until then, keep
            strong actives out and stay out of long sun.
            {recipe.full_minimum_ngn != null && (
              <>
                {' '}
                The full routine with SPF starts at{' '}
                {formatNaira(recipe.full_minimum_ngn)}, which is{' '}
                {formatNaira(
                  Math.max(
                    0,
                    recipe.full_minimum_ngn - Number(recipe.budget_ngn || 0),
                  ),
                )}{' '}
                more than this budget.
              </>
            )}
          </p>
        </div>
      )}

      <div className="recipe-grid">
        <section className="recipe-panel" aria-labelledby="am-title">
          <div className="recipe-panel-head">
            <h2 id="am-title">Morning</h2>
            <span>Every day</span>
          </div>
          <StepList steps={plan.am} />
        </section>

        <section className="recipe-panel" aria-labelledby="pm-title">
          <div className="recipe-panel-head">
            <h2 id="pm-title">Night</h2>
            <span>
              {plan.active_nights?.length
                ? `${plan.active_nights.length} active nights`
                : 'Every day'}
            </span>
          </div>
          <StepList steps={plan.pm} />
          {plan.active_nights?.length > 0 && (
            <p className="recipe-note">
              Use the targeted step on{' '}
              {plan.active_nights.join(', ')}. Keep the other nights simple.
            </p>
          )}
          {plan.beginner_note && (
            <p className="recipe-note">{plan.beginner_note}</p>
          )}
        </section>
      </div>

      {timeline && (
        <section className="recipe-panel recipe-timeline" aria-labelledby="timeline-title">
          <div className="recipe-panel-head">
            <h2 id="timeline-title">What to expect</h2>
            <span>{timeline.focus?.join(' · ')}</span>
          </div>
          <p>{timeline.note}</p>
          <div className="recipe-timeline-row">
            <div>
              <span>First change</span>
              <strong>{timeline.earliest_days}–{timeline.typical_days} days</strong>
            </div>
            <div>
              <span>Full cycle</span>
              <strong>about {timeline.full_days} days</strong>
            </div>
          </div>
          <ul className="recipe-milestones">
            {timeline.milestones?.map((milestone) => (
              <li key={milestone.day}>
                <span>Day {milestone.day}</span>
                {milestone.label}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="recipe-panel" aria-labelledby="products-title">
        <div className="recipe-panel-head">
          <h2 id="products-title">
            {recipe.starter ? 'Starter products' : 'What is in the routine'}
          </h2>
          <span>{products.length} products</span>
        </div>
        <ul className="recipe-products">
          {products.map((product) => (
            <li key={product.id || product.name}>
              {product.image_url ? (
                <img
                  className="recipe-product-image"
                  src={product.image_url}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="recipe-product-image recipe-product-image--empty" />
              )}
              <div>
                <span className="recipe-product-slot">{product.slot}</span>
                <strong>{product.name}</strong>
                <span className="recipe-product-brand">
                  {product.brand} · {product.vendor}
                </span>
                {product.vendor_type === 'official_store' && (
                  <span className="vendor-badge">
                    <CheckIcon /> Official brand store
                  </span>
                )}
                {!product.price_source?.startsWith('user_owned') &&
                  (purchases[product.id || product.name] ? (
                    <span className="bought-line">
                      Bought · refill around{' '}
                      {refillLabel(purchases[product.id || product.name])}{' '}
                      <button
                        type="button"
                        className="inline-link"
                        onClick={() => setPurchases(clearBought(user?.uid, product))}
                      >
                        Undo
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="bought-button"
                      onClick={() => setPurchases(markBought(user?.uid, product))}
                    >
                      I bought this
                    </button>
                  ))}
              </div>
              {product.price_source?.startsWith('user_owned') ? (
                <span className="recipe-product-own">Using your own</span>
              ) : (
                <div className="recipe-product-price">
                  {Number(product.retail_price_ngn) >
                    Number(product.payable_price_ngn) && (
                    <span>{formatNaira(product.retail_price_ngn)}</span>
                  )}
                  <strong>{formatNaira(product.payable_price_ngn)}</strong>
                  {safeBuyUrl(product.buy_url) && (
                    <a
                      className="button button--primary button--small recipe-buy"
                      href={safeBuyUrl(product.buy_url)}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      aria-label={`Buy ${product.name} from ${product.vendor}`}
                    >
                      {product.vendor_type === 'search'
                        ? 'Find on Jumia'
                        : 'Buy now'}{' '}
                      <ArrowRightIcon />
                    </a>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>

        {recipe.starter && (
          <div className="recipe-missing-step">
            <strong>Sunscreen is not included</strong>
            <p>
              Add a broad-spectrum SPF 30+ or higher when your budget allows.
              It is the step that protects the progress from the rest of the
              routine.
            </p>
          </div>
        )}

        <dl className="recipe-totals">
          {savings > 0 && (
            <div>
              <dt>Retail</dt>
              <dd>{formatNaira(totals.retail_ngn)}</dd>
            </div>
          )}
          <div>
            <dt>Products</dt>
            <dd>{formatNaira(productsSubtotal)}</dd>
          </div>
          {savings > 0 && (
            <div>
              <dt>You save</dt>
              <dd>{formatNaira(savings)}</dd>
            </div>
          )}
          <div>
            <dt>Recipe fee</dt>
            <dd>
              {free ? 'Free' : formatNaira(totals.recipe_fee_ngn)}
            </dd>
          </div>
          <div className="recipe-total">
            <dt>Total to start</dt>
            <dd>{formatNaira(totalToStart)}</dd>
          </div>
        </dl>
        <p className="recipe-note">
          Prices are estimates and may change. The recipe fee is separate from
          the products.
        </p>
        {products.some((product) => safeBuyUrl(product.buy_url)) && (
          <div className="authentic-note">
            <strong>
              {hasOnlyOfficialStores
                ? 'Avoid fake products'
                : 'Check the seller before you buy'}
            </strong>
            <p>
              {hasOnlyOfficialStores
                ? 'Our Buy links go to the brand’s official store, not random sellers. Wherever you shop, check the NAFDAC number on the pack, and be careful with prices that look too cheap.'
                : 'Some picks are Jumia marketplace listings or search results. Check the seller rating and the NAFDAC number on the pack, and be careful with prices that look too cheap.'}
            </p>
            <p className="form-hint">
              SkinRecipe may earn a small commission when you buy through these
              links. It does not change your price or which products we
              recommend.
            </p>
          </div>
        )}
      </section>

      {(recipe.safety_notes?.length > 0 || recipe.notes?.length > 0) && (
        <section className="recipe-panel" aria-labelledby="notes-title">
          <div className="recipe-panel-head">
            <h2 id="notes-title">Good to know</h2>
            <span>Read before you start</span>
          </div>
          <ul className="recipe-notes">
            {[...(recipe.safety_notes || []), ...(recipe.notes || [])].map(
              (note) => (
                <li key={note}>
                  <CheckIcon /> {note}
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      <div className="recipe-actions">
        <button
          type="button"
          className="button button--primary"
          onClick={handleDownloadPdf}
          disabled={downloading}
        >
          {downloading ? 'Preparing PDF…' : 'Download recipe PDF'}
        </button>
        <button
          type="button"
          className="button button--secondary"
          onClick={() => navigate('/scan')}
        >
          Scan again
        </button>
      </div>

      <ReminderCard plan={plan} timeline={timeline} />

      <SharePanel
        title="Know someone who needs a routine?"
        lede="Send them your link. Their scan is free, and you move toward a free recipe when they scan."
        message={`SkinRecipe built me a morning and night routine for my ${
          SKIN_LABELS[recipe.reconciled_skin_type]
            ? `${SKIN_LABELS[recipe.reconciled_skin_type]} skin`
            : 'skin'
        } inside a ${formatNaira(recipe.budget_ngn)} budget, with products I can buy here. Get your free skin reading:`}
      />

      <GuidanceLinks />

      <p className="form-hint">
        Cosmetic guidance, not a diagnosis. Patch-test new products. If
        something is painful or persistent, see a qualified professional.
      </p>
    </div>
  )
}
