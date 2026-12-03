import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Dialog from '../components/Dialog.jsx'
import { deleteMyRecipe, getMyRecipes } from '../api.js'
import { formatNaira } from '../lib/format.js'
import { consultationLabels } from '../lib/options.js'
import { downloadRecipePdf } from '../lib/recipePdf.js'
import { useAuth } from '../state/AuthContext.jsx'

function productNames(routine) {
  return (routine?.products || []).map((product) => product.name)
}

export default function MyRecipes() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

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
    return () => {
      active = false
    }
  }, [])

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
                      : 'Free launch recipe'}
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
