import { setTokenProvider } from '../api.js'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseEnabled = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
)

// Google is enabled on the Firebase project, so the button is shown whenever
// Firebase is configured. Set VITE_FIREBASE_GOOGLE_ENABLED=false to hide it.
export const googleEnabled =
  firebaseEnabled && import.meta.env.VITE_FIREBASE_GOOGLE_ENABLED !== 'false'

let appPromise = null

function getFirebaseApp() {
  if (!appPromise) {
    appPromise = import('firebase/app').then(
      ({ initializeApp, getApps, getApp }) => {
        if (getApps().length) return getApp()
        return initializeApp(config)
      },
    )
  }
  return appPromise
}

export function mapUser(user) {
  if (!user) return null
  return {
    uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || 'You',
    email: user.email,
    photoURL: user.photoURL,
  }
}

let authPromise = null

async function getAuthInstance() {
  if (!authPromise) {
    authPromise = Promise.all([
      import('firebase/auth'),
      getFirebaseApp(),
    ]).then(async ([{ getAuth, setPersistence, browserLocalPersistence }, app]) => {
      const auth = getAuth(app)
      try {
        await setPersistence(auth, browserLocalPersistence)
      } catch {
        // Fall back to Firebase's default persistence.
      }
      return auth
    })
  }
  return authPromise
}

export async function watchAuth(callback) {
  if (!firebaseEnabled) {
    callback(null)
    return () => undefined
  }
  try {
    const [{ onAuthStateChanged }, auth] = await Promise.all([
      import('firebase/auth'),
      getAuthInstance(),
    ])
    return onAuthStateChanged(auth, (user) => {
      callback(mapUser(user))
    })
  } catch {
    callback(null)
    return () => undefined
  }
}

export async function signInWithGoogle() {
  const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth')
  const auth = await getAuthInstance()
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const result = await signInWithPopup(auth, provider)
  return mapUser(result.user)
}

export async function signInWithEmail(email, password) {
  const { signInWithEmailAndPassword } = await import('firebase/auth')
  const result = await signInWithEmailAndPassword(
    await getAuthInstance(),
    email,
    password,
  )
  return mapUser(result.user)
}

export async function signUpWithEmail(email, password, name) {
  const { createUserWithEmailAndPassword, updateProfile } = await import(
    'firebase/auth'
  )
  const result = await createUserWithEmailAndPassword(
    await getAuthInstance(),
    email,
    password,
  )
  if (name?.trim()) {
    await updateProfile(result.user, { displayName: name.trim() })
  }
  return mapUser(result.user)
}

export async function updateDisplayName(name) {
  if (!firebaseEnabled || !name?.trim()) return
  try {
    const { updateProfile } = await import('firebase/auth')
    const auth = await getAuthInstance()
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: name.trim() })
    }
  } catch {
    // The onboarding name is still used locally.
  }
}

export async function sendPasswordReset(email) {
  const { sendPasswordResetEmail } = await import('firebase/auth')
  await sendPasswordResetEmail(await getAuthInstance(), email)
}

export async function signOutFirebase() {
  if (!firebaseEnabled) return
  const { signOut } = await import('firebase/auth')
  await signOut(await getAuthInstance())
}

export async function getAccessToken() {
  if (!firebaseEnabled) return null
  try {
    const auth = await getAuthInstance()
    return auth.currentUser ? auth.currentUser.getIdToken() : null
  } catch {
    return null
  }
}

export async function authSnapshot() {
  if (!firebaseEnabled) return null
  try {
    const auth = await getAuthInstance()
    return mapUser(auth.currentUser)
  } catch {
    return null
  }
}

setTokenProvider(getAccessToken)

export function friendlyAuthError(error) {
  const code = error?.code || ''
  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the Google window. Allow pop-ups, or use email below.'
  }
  if (code.includes('operation-not-allowed')) {
    return 'Google sign-in is not enabled for this app yet.'
  }
  if (code.includes('unauthorized-domain')) {
    return 'This domain is not authorised for sign-in yet.'
  }
  if (code.includes('network-request-failed')) {
    return 'Network problem. Check your connection and try again.'
  }
  if (code.includes('wrong-password') || code.includes('invalid-credential')) {
    return 'That email and password do not match.'
  }
  if (code.includes('user-not-found')) {
    return 'No account with that email. Create one instead.'
  }
  if (code.includes('email-already-in-use')) {
    return 'That email already has an account. Sign in instead.'
  }
  if (code.includes('weak-password')) {
    return 'Use at least six characters for the password.'
  }
  if (code.includes('invalid-email')) {
    return 'That email address does not look right.'
  }
  if (code.includes('too-many-requests')) {
    return 'Too many tries. Wait a few minutes, then try again.'
  }
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'The Google window was closed before sign-in finished.'
  }
  return error?.message || 'Sign-in failed. Try again.'
}
