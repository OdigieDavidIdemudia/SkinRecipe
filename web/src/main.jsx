import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/public-sans'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles/tokens.css'
import './styles/app.css'
import App from './App.jsx'
import { AuthProvider } from './state/AuthContext.jsx'
import { AuthDialogProvider } from './state/AuthDialogContext.jsx'
import { registerInstall } from './lib/install.js'

registerInstall()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <AuthDialogProvider>
        <App />
      </AuthDialogProvider>
    </AuthProvider>
  </React.StrictMode>,
)
