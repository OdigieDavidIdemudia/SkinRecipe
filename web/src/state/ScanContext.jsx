import { createContext, useContext, useMemo, useState } from 'react'

const ScanContext = createContext(null)
const RESULT_KEY = 'skinrecipe-preview'
const PROFILE_KEY = 'skinrecipe-profile'

function read(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // State still works for this page even if storage is unavailable.
  }
}

export function ScanProvider({ children }) {
  const [result, setResultState] = useState(() => read(RESULT_KEY, null))
  const [profile, setProfileState] = useState(() =>
    read(PROFILE_KEY, { skinType: '', concerns: [], budget: '' }),
  )

  const setResult = (value) => {
    setResultState(value)
    write(RESULT_KEY, value)
  }

  const setProfile = (value) => {
    setProfileState(value)
    write(PROFILE_KEY, value)
  }

  const clear = () => {
    setResultState(null)
    write(RESULT_KEY, null)
  }

  const value = useMemo(
    () => ({ result, setResult, profile, setProfile, clear }),
    [result, profile],
  )

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>
}

export function useScan() {
  const context = useContext(ScanContext)
  if (!context) {
    throw new Error('useScan must be used inside ScanProvider')
  }
  return context
}
