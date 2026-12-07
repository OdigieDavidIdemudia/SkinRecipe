import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  approveAdminReferral,
  deleteAdminUser,
  getAdminAudit,
  getAdminPayments,
  getAdminRecipes,
  getAdminReferrals,
  getAdminSummary,
  getAdminUser,
  getAdminUsers,
  setAdminUserDisabled,
  voidAdminReferral,
} from '../api.js'
import { formatNaira } from '../lib/format.js'
import { useAuth } from '../state/AuthContext.jsx'

function fmt(value, digits = 3) {
  const number = Number(value)
  return value == null || !Number.isFinite(number) ? '—' : number.toFixed(digits)
}

function dateLabel(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function Stat({ label, value, hint }) {
  return (
    <div className="admin-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  )
}

function PaymentTable({ payments }) {
  if (!payments.length) {
    return <p className="admin-empty">No payments yet.</p>
  }
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Email</th>
            <th>Status</th>
            <th>Amount</th>
            <th>Reference</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td>{dateLabel(payment.created_at)}</td>
              <td>{payment.email || '—'}</td>
              <td>
                <span className={`admin-pill is-${payment.status}`}>
                  {payment.status}
                </span>
              </td>
              <td>{formatNaira(payment.amount_ngn)}</td>
              <td className="admin-mono">{payment.reference || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Admin() {
  const { user } = useAuth()
  const [tab, setTab] = useState('overview')
  const [summary, setSummary] = useState(null)
  const [payments, setPayments] = useState([])
  const [users, setUsers] = useState([])
  const [recipes, setRecipes] = useState([])
  const [audit, setAudit] = useState([])
  const [referrals, setReferrals] = useState([])
  const [search, setSearch] = useState('')
  const [selectedUid, setSelectedUid] = useState('')
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function loadAll() {
    setLoading(true)
    setError('')
    try {
      const [
        summaryData,
        paymentData,
        userData,
        recipeData,
        auditData,
        referralData,
      ] = await Promise.all([
        getAdminSummary(),
        getAdminPayments(),
        getAdminUsers(search),
        getAdminRecipes(),
        getAdminAudit(),
        getAdminReferrals(),
      ])
      setSummary(summaryData)
      setPayments(paymentData.payments || [])
      setUsers(userData.users || [])
      setRecipes(recipeData.recipes || [])
      setAudit(auditData.audit || [])
      setReferrals(referralData.referrals || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleReferral(referral, action) {
    const verb = action === 'approve' ? 'approve' : 'void'
    if (
      action === 'void' &&
      !window.confirm(
        `Void the referral from ${referral.referrer_email || referral.referrer_uid}? Unused rewards may be removed.`,
      )
    ) {
      return
    }
    try {
      if (action === 'approve') {
        await approveAdminReferral(referral.referred_uid)
      } else {
        await voidAdminReferral(referral.referred_uid)
      }
      await loadAll()
    } catch (err) {
      setError(`Could not ${verb} the referral: ${err.message}`)
    }
  }

  async function runSearch(event) {
    event.preventDefault()
    setError('')
    try {
      const data = await getAdminUsers(search)
      setUsers(data.users || [])
    } catch (err) {
      setError(err.message)
    }
  }

  async function openUser(uid) {
    setSelectedUid(uid)
    setDetail(null)
    try {
      setDetail(await getAdminUser(uid))
    } catch (err) {
      setError(err.message)
    }
  }

  async function toggleDisabled(disabled) {
    if (!detail) return
    try {
      await setAdminUserDisabled(detail.user.firebase_uid, disabled)
      await openUser(detail.user.firebase_uid)
      const data = await getAdminUsers(search)
      setUsers(data.users || [])
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeUser() {
    if (!detail) return
    const email = detail.user.email || detail.user.firebase_uid
    if (!window.confirm(`Delete ${email} and all their data?`)) return
    try {
      await deleteAdminUser(detail.user.firebase_uid)
      setDetail(null)
      setSelectedUid('')
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="container admin-page">
      <div className="admin-head">
        <div>
          <p className="recipe-kicker">Internal</p>
          <h1>SkinRecipe admin</h1>
          <p>Analytics, users, payments and recipes.</p>
        </div>
        <Link className="button button--secondary button--small" to="/">
          View site
        </Link>
      </div>

      {error && (
        <div className="error-panel" role="alert">
          <strong>Admin request failed</strong>
          <span>{error}</span>
        </div>
      )}

      <div className="admin-tabs">
        {[
          'overview',
          'users',
          'payments',
          'recipes',
          'referrals',
          'audit',
        ].map(
          (item) => (
            <button
              key={item}
              type="button"
              className={`admin-tab${tab === item ? ' is-active' : ''}`}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ),
        )}
      </div>

      {loading && <p className="admin-empty">Loading admin data…</p>}

      {!loading && tab === 'overview' && summary && (
        <>
          <div className="admin-stats">
            <Stat label="Users" value={summary.users} hint={`${summary.users_30d} in 30 days`} />
            <Stat
              label="Profiles completed"
              value={summary.profiles_completed}
              hint={`${summary.terms_accepted} accepted terms`}
            />
            <Stat
              label="Scans"
              value={summary.scans}
              hint={`${summary.scans_30d} in 30 days`}
            />
            <Stat
              label="Recipes"
              value={summary.recipes}
              hint={`${summary.scan_to_recipe_pct}% of scans`}
            />
            <Stat
              label="Paid recipes"
              value={summary.paid_recipes}
              hint={`${summary.free_recipes} free`}
            />
            <Stat
              label="Revenue"
              value={summary.revenue_ngn ? formatNaira(summary.revenue_ngn) : '₦0'}
              hint="Paid recipe fees"
            />
            <Stat
              label="Suspended"
              value={summary.disabled_users}
              hint="Disabled accounts"
            />
          </div>

          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Recent payments</h2>
              <button
                type="button"
                className="inline-link"
                onClick={() => setTab('payments')}
              >
                See all
              </button>
            </div>
            <PaymentTable payments={payments.slice(0, 8)} />
          </section>
        </>
      )}

      {!loading && tab === 'users' && (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Users</h2>
            <form className="admin-search" onSubmit={runSearch}>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search email, name or UID"
                aria-label="Search users"
              />
              <button type="submit" className="button button--secondary button--small">
                Search
              </button>
            </form>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Name</th>
                  <th>Joined</th>
                  <th>Recipes</th>
                  <th>Paid</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr
                    key={item.firebase_uid}
                    className={`is-clickable${
                      selectedUid === item.firebase_uid ? ' is-selected' : ''
                    }`}
                    onClick={() => openUser(item.firebase_uid)}
                  >
                    <td>{item.email || '—'}</td>
                    <td>{item.name || '—'}</td>
                    <td>{dateLabel(item.created_at)}</td>
                    <td>{item.recipe_count}</td>
                    <td>{formatNaira(item.paid_ngn) || '₦0'}</td>
                    <td>
                      {item.disabled_at ? (
                        <span className="admin-pill is-disabled">suspended</span>
                      ) : (
                        <span className="admin-pill is-active">active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {detail && (
            <div className="admin-user-detail">
              <div className="admin-panel-head">
                <div>
                  <h3>{detail.user.email}</h3>
                  <p className="form-hint">
                    {detail.user.firebase_uid} · joined {dateLabel(detail.user.created_at)}
                  </p>
                </div>
                <div className="admin-actions">
                  <button
                    type="button"
                    className="button button--secondary button--small"
                    onClick={() => toggleDisabled(!detail.user.disabled_at)}
                    disabled={detail.user.firebase_uid === user?.uid}
                  >
                    {detail.user.disabled_at ? 'Enable account' : 'Disable account'}
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--small admin-danger"
                    onClick={removeUser}
                    disabled={detail.user.firebase_uid === user?.uid}
                  >
                    Delete user
                  </button>
                </div>
              </div>

              <div className="admin-detail-grid">
                <div>
                  <h4>Profile</h4>
                  <dl className="admin-facts">
                    <div><dt>Name</dt><dd>{detail.user.profile?.name || detail.user.name || '—'}</dd></div>
                    <div><dt>Gender</dt><dd>{detail.user.profile?.gender || '—'}</dd></div>
                    <div><dt>Skin type</dt><dd>{detail.user.profile?.skin_type || '—'}</dd></div>
                    <div><dt>Budget</dt><dd>{detail.user.profile?.budget || '—'}</dd></div>
                    <div><dt>Goals</dt><dd>{(detail.user.profile?.goals || []).join(', ') || '—'}</dd></div>
                    <div><dt>Sensitivities</dt><dd>{(detail.user.profile?.sensitivities || []).join(', ') || '—'}</dd></div>
                    <div><dt>Terms</dt><dd>{detail.user.terms_version || '—'} · {dateLabel(detail.user.terms_accepted_at)}</dd></div>
                    <div><dt>Privacy</dt><dd>{detail.user.privacy_version || '—'} · {dateLabel(detail.user.privacy_accepted_at)}</dd></div>
                  </dl>
                </div>
                <div>
                  <h4>Recent scans</h4>
                  {detail.scans.length === 0 ? (
                    <p className="admin-empty">No scans.</p>
                  ) : (
                    <ul className="admin-list">
                      {detail.scans.slice(0, 5).map((scan) => (
                        <li key={scan.scan_id} className="admin-scan">
                          <div className="admin-scan-head">
                            <span>{dateLabel(scan.created_at)}</span>
                            <strong>Texture {scan.texture_score ?? '—'}</strong>
                            <span>Pores {scan.pore_visibility || '—'}</span>
                          </div>
                          {scan.details && (
                            <details className="admin-scan-details">
                              <summary>Why it read this way</summary>
                              <dl className="admin-facts">
                                <div><dt>Side light</dt><dd>{scan.details.side_light ? `Yes (${fmt(scan.details.cheek_light_difference)})` : 'No'}</dd></div>
                                <div><dt>Brightness / glare</dt><dd>{fmt(scan.details.brightness)} / {fmt(scan.details.glare)}</dd></div>
                                <div><dt>Sharpness</dt><dd>{fmt(scan.details.sharpness, 1)}</dd></div>
                                <div><dt>Face size</dt><dd>{fmt(scan.details.face_span)} (min 0.22)</dd></div>
                                <div><dt>Dark spots</dt><dd>{scan.details.pigment_assessed === false ? 'Not assessed (light)' : `${scan.details.pigment_severity || '—'} ${(scan.details.pigment_zones || []).join(', ')}`}</dd></div>
                                <div><dt>Shine T / cheeks</dt><dd>{fmt(scan.details.t_zone_shine)} / {fmt(scan.details.u_zone_shine)}</dd></div>
                                <div><dt>Roughest area</dt><dd>{scan.details.roughest_zone || '—'} ({fmt(scan.details.roughest_value)})</dd></div>
                                <div><dt>Most redness</dt><dd>{scan.details.redness_zone || '—'} ({fmt(scan.details.redness_value)})</dd></div>
                                <div><dt>Most red spots</dt><dd>{scan.details.red_spots_zone || '—'} ({fmt(scan.details.red_spots_value)})</dd></div>
                                <div><dt>Views used</dt><dd>{(scan.details.used_views || []).join(', ') || 'single photo'}</dd></div>
                              </dl>
                              {scan.details.summary && (
                                <p className="admin-empty">{scan.details.summary}</p>
                              )}
                            </details>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <h4>Recipes</h4>
              {detail.recipes.length === 0 ? (
                <p className="admin-empty">No recipes.</p>
              ) : (
                <ul className="admin-list">
                  {detail.recipes.map((recipe) => (
                    <li key={recipe.id}>
                      <span>{dateLabel(recipe.created_at)}</span>
                      <span className={`admin-pill is-${recipe.status}`}>{recipe.status}</span>
                      <strong>{recipe.amount_ngn ? formatNaira(recipe.amount_ngn) : 'Free'}</strong>
                      <code>{recipe.reference || '—'}</code>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {!loading && tab === 'payments' && (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Payments</h2>
            <span>{payments.length} records</span>
          </div>
          <PaymentTable payments={payments} />
        </section>
      )}

      {!loading && tab === 'recipes' && (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Recipes</h2>
            <span>{recipes.length} records</span>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Amount</th>
                  <th>Products</th>
                </tr>
              </thead>
              <tbody>
                {recipes.map((recipe) => (
                  <tr key={recipe.id}>
                    <td>{dateLabel(recipe.created_at)}</td>
                    <td>{recipe.email || '—'}</td>
                    <td><span className={`admin-pill is-${recipe.status}`}>{recipe.status}</span></td>
                    <td>{recipe.amount_ngn ? formatNaira(recipe.amount_ngn) : 'Free'}</td>
                    <td>{(recipe.products || []).join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!loading && tab === 'referrals' && (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Referrals</h2>
            <span>{referrals.length} records</span>
          </div>
          {referrals.length === 0 ? (
            <p className="admin-empty">No referrals yet.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Referrer</th>
                    <th>Referred</th>
                    <th>Status</th>
                    <th>Reason</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.map((referral) => (
                    <tr key={referral.referred_uid}>
                      <td>{dateLabel(referral.created_at)}</td>
                      <td>{referral.referrer_email || referral.referrer_uid}</td>
                      <td>
                        {referral.referred_email || referral.referred_uid}
                      </td>
                      <td>
                        <span className="admin-pill">
                          {referral.status}
                        </span>
                      </td>
                      <td>{referral.flagged_reason || '—'}</td>
                      <td className="admin-actions">
                        {referral.status !== 'QUALIFIED' &&
                          referral.status !== 'VOIDED' && (
                            <button
                              type="button"
                              className="button button--primary button--small"
                              onClick={() =>
                                handleReferral(referral, 'approve')
                              }
                            >
                              Approve
                            </button>
                          )}
                        {referral.status !== 'VOIDED' && (
                          <button
                            type="button"
                            className="button button--secondary button--small"
                            onClick={() => handleReferral(referral, 'void')}
                          >
                            Void
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!loading && tab === 'audit' && (
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Admin audit log</h2>
            <span>{audit.length} entries</span>
          </div>
          {audit.length === 0 ? (
            <p className="admin-empty">No admin actions yet.</p>
          ) : (
            <ul className="admin-list">
              {audit.map((item, index) => (
                <li key={`${item.created_at}-${index}`}>
                  <span>{dateLabel(item.created_at)}</span>
                  <strong>{item.action}</strong>
                  <span>{item.admin_email || '—'}</span>
                  <code>{item.target_uid || '—'}</code>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
