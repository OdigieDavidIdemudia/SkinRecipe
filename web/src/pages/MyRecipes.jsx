import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Dialog from '../components/Dialog.jsx'
import { CheckIcon } from '../components/Icons.jsx'
import {
  claimReferralReward,
  deleteMyRecipe,
  getMyRecipes,
  getReferralSummary,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import { consultationLabels } from '../lib/options.js'
import { downloadRecipePdf } from '../lib/recipePdf.js'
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
      setReferralError('Copy the link from the box above.')
    }
  }

  function whatsappHref() {
    const text = `I used SkinRecipe to build a routine that fits my skin and budget. Use my link: ${referral?.share_url || ''}`
    return `https://wa.me/?text=${encodeURIComponent(text)}`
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
          <h1>Your recipes</h1>
          <p>Loading your saved recipes…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container preview-wrap my-recipes">
      <div className="page-header">
        <h1>Your recipes</h1>
        <p>
          Every recipe you have unlocked, with the reading and products you got
          at the time.
        </p>
      </div>

      {referral && (
        <section
          className="referral-panel"
          id="referrals"
          aria-labelledby="referrals-title"
        >
          <div className="referral-head">
            <div>
              <p className="eyebrow">Referrals</p>
              <h2 id="referrals-title">Better skin is better shared.</h2>
              <p>
                Invite a friend. They get 10% off their first paid unlock, and
                you move toward rewards and badges when they finish their first
                scan.
              </p>
            </div>
            {referral.badge && (
              <span className="referral-badge">
                <strong>{referral.badge.title}</strong>
                <span>Your current badge</span>
              </span>
            )}
          </div>

          <div className="referral-share">
            <div className="referral-code">
              <span>Your code</span>
              <strong>{referral.code}</strong>
            </div>
            <button
              type="button"
              className="button button--secondary button--small"
              onClick={copyInvite}
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <a
              className="button button--primary button--small"
              href={whatsappHref()}
              target="_blank"
              rel="noreferrer"
            >
              Share on WhatsApp
            </a>
          </div>

          <div className="referral-progress">
            <div>
              <strong>
                {referral.counted} / {referral.max}
              </strong>{' '}
              qualified referrals
              {referral.pending > 0 && (
                <span> · {referral.pending} waiting for a scan or review</span>
              )}
              {referral.flagged > 0 && (
                <span> · {referral.flagged} flagged for review</span>
              )}
            </div>
            <div className="referral-bar" aria-hidden="true">
              <span
                style={{
                  width: `${Math.min(
                    100,
                    (referral.counted / referral.max) * 100,
                  )}%`,
                }}
              />
            </div>
            {referral.counted >= referral.max && (
              <p className="form-hint">
                {referral.max} / {referral.max} max referrals reached.
              </p>
            )}
            {referral.next_milestone && (
              <p className="form-hint">
                {referral.next_milestone - referral.counted} more to the next
                reward.
              </p>
            )}
            {referral.friend_discount_ngn > 0 && (
              <p className="form-hint">
                You have 10% off your first paid recipe unlock.
              </p>
            )}
          </div>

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
                  <span>
                    {item.milestone} qualified referrals ·{' '}
                    {rewardLabel(item)}
                  </span>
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
                      {claiming === item.milestone ? 'Claiming.' : 'Claim'}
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
        </section>
      )}

      {referralError && (
        <div className="error-panel" role="alert">
          <strong>Referral rewards</strong>
          <span>{referralError}</span>
        </div>
      )}

      {error && (
        <div className="error-panel" role="alert">
          <strong>We could not load everything</strong>
          <span>{error}</span>
        </div>
      )}

      {recipes.length === 0 ? (
        <div className="empty-recipes">
          <p>No recipes yet. Your first scan will start your history.</p>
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
                  <strong>
                    {recipe.status === 'paid'
                      ? formatNaira(recipe.amount_ngn)
                      : 'Free recipe'}
                  </strong>
                </div>

                <h2>
                  {routine?.reconciled_skin_type
                    ? `${routine.reconciled_skin_type} skin routine`
                    : 'Your SkinRecipe'}
                </h2>

                {scan.texture_score != null && (
                  <p className="history-reading">
                    Smoothness {scan.texture_score}/100 · Pores{' '}
                    {scan.pore_visibility || '—'} ·{' '}
                    {scan.hyperpigmentation_flags?.pigment_assessed === false
                      ? 'Dark spots not assessed'
                      : 'Dark spots checked'}
                  </p>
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
                      ? 'Free'
                      : formatNaira(routine.totals.recipe_fee_ngn)}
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
