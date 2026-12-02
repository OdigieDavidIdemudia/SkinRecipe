import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/public-sans'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import '../styles/tokens.css'
import './lab.css'
import Lab from './Lab.jsx'

ReactDOM.createRoot(document.getElementById('lab-root')).render(
  <React.StrictMode>
    <Lab />
  </React.StrictMode>,
)
