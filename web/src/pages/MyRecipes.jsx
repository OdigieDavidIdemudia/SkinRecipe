import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Dialog from '../components/Dialog.jsx'
import { ArrowRightIcon, CheckIcon } from '../components/Icons.jsx'
import {
  claimReferralReward,
  deleteMyRecipe,
  getMyRecipes,
  getReferralSummary,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import { consultationLabels } from '../lib/options.js'
import { downloadRecipePdf } from '../lib/recipePdf.js'
import { runningLow } from '../lib/purchases.js'
import { useAuth } from '../state/AuthContext.jsx'

function productNames(routine) {
  return (routine?.products || []).map((product) => product.name)
}

function rewardLabel(milestone) {
  if (milestone.reward_type === 'discount') {
    return `${formatNaira(milestone.amount_ngn)} off your next recipe`
  }
  const free =
    milestone.quantity > 1
      ? `${milestone.quantity} free recipes`
      : '1 free recipe'
  if (milestone.vendor_discount_pct) {
    return `${free} + ${milestone.vendor_discount_pct}% partner discount`
  }
  return free
}

function rewardState(reward) {
  if (!reward) return 'Locked'
  if (reward.status === 'READY_TO_CLAIM') return 'Ready to claim'
  if (reward.status === 'CLAIMED') return 'Ready to use'
  if (reward.status === 'RESERVED') return 'In checkout'
  if (reward.status === 'USED') return 'Used'
  if (reward.status === 'VOIDED') return 'Voided'
  return reward.status
}

function routineTitle(routine) {
  const type = routine?.reconciled_skin_type
  if (!type) return 'Your SkinRecipe'
  return `${type.charAt(0).toUpperCase()}${type.slice(1)} skin routine`
}

const INVITE_MESSAGE =
  'I used SkinRecipe to get a free skin reading and a routine that fits my budget, with products sold in Nigeria. Use my link for 10% off your unlock:'

export default function MyRecipes() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [referral, setReferral] = useState(null)
  const [referralError, setReferralError] = useState('')
  const [claiming, setClaiming] = useState(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    getMyRecipes()
      .then((data) => {
        if (active) setRecipes(data.recipes || [])
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    getReferralSummary()
      .then((data) => {
        if (active) setReferral(data)
      })
      .catch((err) => {
        if (active) setReferralError(err.message)
      })
    return () => {
      active = false
    }
  }, [])

  // Arriving from "Invite friends" links: scroll once the panel exists.
  useEffect(() => {
    if (!referral || window.location.hash !== '#referrals') return
    document.getElementById('referrals')?.scrollIntoView({ block: 'start' })
  }, [referral])

  async function claim(milestone) {
    setClaiming(milestone)
    setReferralError('')
    try {
      const data = await claimReferralReward(milestone)
      setReferral(data.summary)
    } catch (err) {
      setReferralError(err.message)
    } finally {
      setClaiming(null)
    }
  }

  async function copyInvite() {
    if (!referral?.share_url) return
    try {
      await navigator.clipboard.writeText(referral.share_url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setReferralError(
        'Copy did not work. Press and hold the link to copy it.',
      )
    }
  }

  function whatsappHref() {
    const text = `${INVITE_MESSAGE} ${referral?.share_url || ''}`
    return `https://wa.me/?text=${encodeURIComponent(text)}`
  }

  function telegramHref() {
    return `https://t.me/share/url?url=${encodeURIComponent(
      referral?.share_url || '',
    )}&text=${encodeURIComponent(INVITE_MESSAGE)}`
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteMyRecipe(deleteTarget.id)
      setRecipes((current) =>
        current.filter((recipe) => recipe.id !== deleteTarget.id),
      )
      setDeleteTarget(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  function download(recipe) {
    const routine = recipe.payload?.routine
    if (!routine) return
    downloadRecipePdf({
      recipe: routine,
      humanLine: recipe.payload?.human_line,
      name: user?.name?.split(' ')[0] || 'there',
      tailoredTo: consultationLabels(recipe.payload?.profile || {}),
      free: recipe.status === 'free',
      badge: referral?.badge,
    })
  }

  if (loading) {
    return (
      <div className="container preview-wrap">
        <div className="page-header">
          <h1>Your account</h1>
          <p>Loading your recipes and rewards…</p>
        </div>
      </div>
    )
  }

  const firstName = user?.name?.split(' ')[0]
  const lowItems = runningLow(user?.uid)
  const readyRewards = (referral?.milestones || []).filter(
    (item) => item.reward?.status === 'READY_TO_CLAIM',
  )
  const nextMilestone = referral?.milestones?.find(
    (item) => item.milestone === referral.next_milestone,
  )
  const toNext = nextMilestone
    ? nextMilestone.milestone - referral.counted
    : 0
  const progressPct = referral
    ? Math.min(100, (referral.counted / referral.max) * 100)
    : 0

  return (
    <div className="container preview-wrap my-recipes">
      <div className="account-head">
        <div>
          <h1>{firstName ? `Hi ${firstName}` : 'Your account'}</h1>
          <p>Your recipes, your invite link and your rewards, in one place.</p>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={() => navigate('/scan')}
        >
          Scan my skin <ArrowRightIcon />
        </button>
      </div>

      <dl className="account-stats">
        <div>
          <dt>Recipes</dt>
          <dd>{recipes.length}</dd>
        </div>
        <div>
          <dt>Friends who scanned</dt>
          <dd>
            {referral ? `${referral.counted} / ${referral.max}` : '—'}
          </dd>
        </div>
        <div>
          <dt>Badge</dt>
          <dd>{referral?.badge?.title || 'None yet'}</dd>
        </div>
      </dl>

      {lowItems.length > 0 && (
        <section className="running-low" aria-labelledby="running-low-title">
          <h2 id="running-low-title">Running low soon</h2>
          <ul>
            {lowItems.map((item) => (
              <li key={item.key}>
                <div>
                  <strong>
                    {item.brand} {item.name}
                  </strong>
                  <span>
                    {item.daysLeft <= 0
                      ? 'Probably finished by now'
                      : `About ${item.daysLeft} day${item.daysLeft === 1 ? '' : 's'} left`}
                  </span>
                </div>
                {item.buy_url?.startsWith('https://') ? (
                  <a
                    className="button button--primary button--small"
                    href={item.buy_url}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                  >
                    Buy again
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="form-hint">
            Estimated from when you tapped “I bought this” and typical daily
            use. Saved on this phone only.
          </p>
        </section>
      )}

      {referralError && (
        <div className="error-panel" role="alert">
          <strong>Referral rewards</strong>
          <span>{referralError}</span>
        </div>
      )}

      {referral && (
        <section
          className="referral-panel"
          id="referrals"
          aria-labelledby="referrals-title"
        >
          <div className="referral-head">
            <h2 id="referrals-title">Invite friends, earn free recipes</h2>
            <p>
              Friends get 10% off their first unlock. You earn a reward when
              they finish their first scan.
            </p>
          </div>

          {readyRewards.map((item) => (
            <div className="referral-ready" key={item.milestone} role="status">
              <div>
                <strong>Reward ready: {item.title}</strong>
                <span>{rewardLabel(item)}</span>
              </div>
              <button
                type="button"
                className="button button--primary button--small"
                onClick={() => claim(item.milestone)}
                disabled={claiming === item.milestone}
              >
                {claiming === item.milestone ? 'Claiming…' : 'Claim reward'}
              </button>
            </div>
          ))}

          <div className="referral-share">
            <div className="referral-link-box">
              <span className="referral-link-label">Your invite link</span>
              <code className="referral-link-url">{referral.share_url}</code>
              <span className="referral-link-code">
                Code <strong>{referral.code}</strong>
              </span>
            </div>
            <div className="referral-share-buttons">
              <a
                className="button button--primary"
                href={whatsappHref()}
                target="_blank"
                rel="noreferrer"
              >
                Share on WhatsApp
              </a>
              <a
                className="button button--secondary"
                href={telegramHref()}
                target="_blank"
                rel="noreferrer"
              >
                Telegram
              </a>
              <button
                type="button"
                className="button button--secondary"
                onClick={copyInvite}
              >
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>

          <ol className="referral-how" aria-label="How referrals work">
            <li>
              <span>1</span>Send your link
            </li>
            <li>
              <span>2</span>Friend signs up from it
            </li>
            <li>
              <span>3</span>They finish a scan, you earn
            </li>
          </ol>

          <div className="referral-progress">
            <p className="referral-progress-line">
              <strong>
                {referral.counted} of {referral.max}
              </strong>{' '}
              friends have scanned
              {nextMilestone && (
                <>
                  {' '}
                  · <strong>{toNext}</strong> more for{' '}
                  {rewardLabel(nextMilestone)}
                </>
              )}
            </p>
            <div className="referral-track" aria-hidden="true">
              <div className="referral-bar">
                <span style={{ width: `${progressPct}%` }} />
              </div>
              {referral.milestones.map((item) => (
                <span
                  key={item.milestone}
                  className={`referral-tick${item.reached ? ' is-reached' : ''}`}
                  style={{ left: `${(item.milestone / referral.max) * 100}%` }}
                >
                  {item.milestone}
                </span>
              ))}
            </div>
            {(referral.pending > 0 || referral.flagged > 0) && (
              <p className="form-hint">
                {referral.pending > 0 &&
                  `${referral.pending} signed up and still need to finish a scan.`}
                {referral.flagged > 0 &&
                  ` ${referral.flagged} under review.`}
              </p>
            )}
            {referral.counted >= referral.max && (
              <p className="form-hint">
                You have reached the {referral.max}-friend maximum. Thank you.
              </p>
            )}
            {referral.friend_discount_ngn > 0 && (
              <p className="form-hint">
                You have 10% off your first paid recipe unlock.
              </p>
            )}
          </div>

          <details className="referral-rewards">
            <summary>All rewards</summary>
            <ul className="referral-milestones">
              {referral.milestones.map((item) => (
                <li
                  key={item.milestone}
                  className={`referral-milestone${
                    item.reached ? ' is-reached' : ''
                  }`}
                >
                  <span className="referral-milestone-number">
                    {item.milestone}
                  </span>
                  <div className="referral-milestone-body">
                    <strong>{item.title}</strong>
                    <span>{rewardLabel(item)}</span>
                    {item.reward?.vendor_code && (
                      <code className="referral-vendor-code">
                        {item.reward.vendor_code}
                      </code>
                    )}
                  </div>
                  <div className="referral-milestone-action">
                    {item.reward?.status === 'READY_TO_CLAIM' ? (
                      <button
                        type="button"
                        className="button button--primary button--small"
                        onClick={() => claim(item.milestone)}
                        disabled={claiming === item.milestone}
                      >
                        {claiming === item.milestone ? 'Claiming…' : 'Claim'}
                      </button>
                    ) : (
                      <span className="referral-state">
                        {rewardState(item.reward)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="form-hint">
              Rewards apply automatically at your next recipe unlock. Partner
              codes are for the vendor checkout and are single-use.
            </p>
          </details>
        </section>
      )}

      {error && (
        <div className="error-panel" role="alert">
          <strong>We could not load everything</strong>
          <span>{error}</span>
        </div>
      )}

      <section className="account-recipes" aria-labelledby="recipes-title">
        <h2 id="recipes-title">
          Your recipes{' '}
          {recipes.length > 0 && (
            <span className="account-count">{recipes.length}</span>
          )}
        </h2>

        {recipes.length === 0 ? (
          <div className="empty-recipes">
            <p>
              No recipes yet. Your scan is free, and your first recipe will be
              saved here.
            </p>
            <button
              type="button"
              className="button button--primary"
              onClick={() => navigate('/scan')}
            >
              Scan my skin
            </button>
          </div>
        ) : (
          <div className="recipe-history">
            {recipes.map((recipe) => {
              const routine = recipe.payload?.routine
              const profile = recipe.payload?.profile || {}
              const scan = recipe.payload?.scan || {}
              const names = productNames(routine)
              const tailored = consultationLabels(profile)
              const created = recipe.created_at
                ? new Intl.DateTimeFormat('en-NG', {
                    dateStyle: 'medium',
                  }).format(new Date(recipe.created_at))
                : null
              return (
                <article className="history-card" key={recipe.id}>
                  <div className="history-card-head">
                    <div>
                      <span
                        className={`status ${
                          recipe.status === 'paid'
                            ? 'status--ready'
                            : 'status--scan'
                        }`}
                      >
                        {recipe.status === 'paid' ? 'Paid' : 'Free'}
                      </span>
                      {created && (
                        <span className="history-date">{created}</span>
                      )}
                    </div>
                    {routine?.budget_ngn ? (
                      <span className="history-budget">
                        Budget {formatNaira(routine.budget_ngn)}
                      </span>
                    ) : null}
                  </div>

                  <h3>{routineTitle(routine)}</h3>

                  {scan.texture_score != null && (
                    <ul className="history-reading">
                      <li>
                        Smoothness <strong>{scan.texture_score}/100</strong>
                      </li>
                      <li>
                        Pores <strong>{scan.pore_visibility || '—'}</strong>
                      </li>
                      <li>
                        Dark spots{' '}
                        <strong>
                          {scan.hyperpigmentation_flags?.pigment_assessed ===
                          false
                            ? 'not assessed'
                            : 'checked'}
                        </strong>
                      </li>
                    </ul>
                  )}

                  {tailored.length > 0 && (
                    <p className="history-tailored">
                      <strong>Tailored to:</strong> {tailored.join(' · ')}
                    </p>
                  )}

                  {names.length > 0 && (
                    <ul className="history-products">
                      {names.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  )}

                  {routine?.totals && (
                    <p className="history-total">
                      Products {formatNaira(routine.totals.discounted_ngn)} ·
                      Recipe fee{' '}
                      {recipe.status === 'free'
                        ? 'free'
                        : formatNaira(recipe.amount_ngn || routine.totals.recipe_fee_ngn)}
                    </p>
                  )}

                  <div className="history-actions">
                    <Link
                      className="button button--primary button--small"
                      to={`/recipe?id=${recipe.id}`}
                    >
                      Open recipe
                    </Link>
                    <button
                      type="button"
                      className="button button--secondary button--small"
                      onClick={() => download(recipe)}
                      disabled={!routine}
                    >
                      Download PDF
                    </button>
                    <button
                      type="button"
                      className="inline-link history-delete"
                      onClick={() => setDeleteTarget(recipe)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {copied && (
        <div className="toast" role="status" aria-live="polite">
          <CheckIcon aria-hidden="true" />
          Link copied
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete this recipe?"
        description="It will disappear from your history. Your payment record stays for accounting."
        closeLabel="Keep it"
      >
        <p>
          This removes the recipe and its reading from your account. You cannot
          undo it.
        </p>
        <button
          type="button"
          className="button button--primary"
          onClick={confirmDelete}
          disabled={deleting}
        >
          {deleting ? 'Deleting…' : 'Delete recipe'}
        </button>
      </Dialog>
    </div>
  )
}
