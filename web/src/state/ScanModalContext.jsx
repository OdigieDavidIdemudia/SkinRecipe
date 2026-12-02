import { createContext, useContext, useMemo, useRef, useState } from 'react'
import ScanModal from '../components/ScanModal.jsx'

const ScanModalContext = createContext(null)

export function ScanModalProvider({ children }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)

  const value = useMemo(
    () => ({
      open,
      openScanner: (trigger) => {
        triggerRef.current = trigger || document.activeElement
        setOpen(true)
      },
      closeScanner: () => setOpen(false),
    }),
    [open],
  )

  return (
    <ScanModalContext.Provider value={value}>
      {children}
      <ScanModal
        open={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      />
    </ScanModalContext.Provider>
  )
}

export function useScanModal() {
  const context = useContext(ScanModalContext)
  if (!context) {
    throw new Error('useScanModal must be used inside ScanModalProvider')
  }
  return context
}
