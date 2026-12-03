import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { verifyPayment } from '../api.js'
import { saveRecipe } from '../lib/recipeStore.js'
import { useAuth } from '../state/AuthContext.jsx'
import { useAuthDialog } from '../state/AuthDialogContext.jsx'

export default function PaymentCallback() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, loading: authLoading, firebaseEnabled } = useAuth()
  const { openSignIn } = useAuthDialog()
  const [state, setState] = useState('checking')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (authLoading) return undefined
    if (firebaseEnabled && !user) {
      setState('signin')
      return undefined
    }

    const reference =
      params.get('reference') || params.get('trxref') || ''
    if (!reference) {
      setState('error')
      setMessage('The payment reference is missing. Open the reading again.')
      return undefined
    }

    let cancelled = false
    setState('checking')
    verifyPayment({ reference })
      .then((data) => {
        if (cancelled) return
        if (data.recipe) {
          saveRecipe({
            recipeId: data.recipe_id,
            recipe: data.recipe,
            status: data.status,
            uid: user?.uid,
          })
          navigate('/recipe', { replace: true })
          return
        }
        setState('error')
        setMessage(
          'The payment went through, but the routine did not open. Contact support with this reference.',
        )
      })
      .catch((error) => {
        if (cancelled) return
        setState('error')
        setMessage(error.message || 'We could not confirm the payment.')
      })

    return () => {
      cancelled = true
    }
  }, [authLoading, firebaseEnabled, navigate, params, user])

  return (
    <div className="container preview-wrap">
      <div className="page-header">
        <h1>
          {state === 'signin'
            ? 'Sign in to open your recipe'
            : state === 'checking'
              ? 'Confirming your payment…'
              : 'We could not confirm it'}
        </h1>
        <p>
          {state === 'signin'
            ? 'Your payment is safe. Sign in with the same account you used at checkout.'
            : state === 'checking'
              ? 'This takes a moment. Do not close the page.'
              : message}
        </p>
      </div>
      {state === 'signin' && (
        <div className="preview-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() =>
              openSignIn(undefined, {
                title: 'Sign in to open your recipe',
                description: 'Use the same account you used at checkout.',
              })
            }
          >
            Sign in
          </button>
        </div>
      )}
      {state === 'error' && (
        <div className="preview-actions">
          <Link className="button button--primary" to="/preview">
            Back to the reading
          </Link>
          <Link className="button button--secondary" to="/scan">
            Scan again
          </Link>
        </div>
      )}
    </div>
  )
}
