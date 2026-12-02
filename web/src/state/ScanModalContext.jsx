import { createContext, useContext, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { onboardingDone } from '../lib/onboarding.js'

const ScanModalContext = createContext(null)

export function ScanModalProvider({ children }) {
  const navigate = useNavigate()

  const value = useMemo(
    () => ({
      openScanner: () =>
        navigate(onboardingDone() ? '/scan' : '/welcome?next=%2Fscan'),
    }),
    [navigate],
  )

  return (
    <ScanModalContext.Provider value={value}>
      {children}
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
