import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Dialog from './Dialog.jsx'
import ThreeAngleScan from './ThreeAngleScan.jsx'
import { useScan } from '../state/ScanContext.jsx'

export default function ScanModal({ open, onClose, returnFocusRef }) {
  const navigate = useNavigate()
  const { setResult } = useScan()
  const [consent, setConsent] = useState(false)
  const [active, setActive] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setActive(false)
      setConsent(false)
      setError('')
    }
  }, [open])

  function start() {
    if (!consent) {
      setError('Tick the consent box before we open the camera.')
      return
    }
    setError('')
    setActive(true)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          setActive(false)
          onClose()
        }
      }}
      title="Scan your face"
      description="Three quick angles — front, left and right — become one reading. The photos are deleted after scoring."
      closeLabel="Close"
      returnFocusRef={returnFocusRef}
    >
      {active ? (
        <ThreeAngleScan
          active={active}
          onComplete={(result) => {
            setResult(result)
            setActive(false)
            onClose()
            navigate('/preview')
          }}
          onCancel={() => setActive(false)}
        />
      ) : (
        <div className="scan-modal">
          <div className="notice">
            <strong>Three angles, one reading.</strong> Turn your head about
            30° to each side when we ask. Even daylight gives the best result.
          </div>

          <label className="checkbox-row checkbox-row--consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span>
              I agree to use these photos for this scan. They are deleted after
              scoring.
            </span>
          </label>

          {error && (
            <div className="error-panel" role="alert">
              <strong>One more thing</strong>
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            className="button button--primary"
            onClick={start}
            disabled={!consent}
          >
            Scan my face
          </button>

          <p className="form-hint">
            Want to set your skin type and budget first?{' '}
            <Link className="inline-link" to="/scan" onClick={onClose}>
              Open the full scan
            </Link>
            .
          </p>
        </div>
      )}
    </Dialog>
  )
}
