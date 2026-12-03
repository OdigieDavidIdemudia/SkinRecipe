import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import AdminGate from './components/AdminGate.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import Home from './pages/Home.jsx'
import Admin from './pages/Admin.jsx'
import Welcome from './pages/Welcome.jsx'
import MyRecipes from './pages/MyRecipes.jsx'
import Scan from './pages/Scan.jsx'
import Preview from './pages/Preview.jsx'
import Recipe from './pages/Recipe.jsx'
import PaymentCallback from './pages/PaymentCallback.jsx'
import Legal from './pages/Legal.jsx'
import NotFound from './pages/NotFound.jsx'
import { ScanProvider } from './state/ScanContext.jsx'
import { ScanModalProvider } from './state/ScanModalContext.jsx'
import { captureReferralFromUrl } from './lib/referral.js'

export default function App() {
  useEffect(() => {
    captureReferralFromUrl()
  }, [])

  return (
    <BrowserRouter>
      <ScanProvider>
        <ScanModalProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route element={<RequireAuth />}>
                <Route path="welcome" element={<Welcome />} />
                <Route path="scan" element={<Scan />} />
                <Route path="recipes" element={<MyRecipes />} />
                <Route
                  path="admin"
                  element={
                    <AdminGate>
                      <Admin />
                    </AdminGate>
                  }
                />
              </Route>
              <Route path="preview" element={<Preview />} />
              <Route path="recipe" element={<Recipe />} />
              <Route path="payment/callback" element={<PaymentCallback />} />
              <Route path="legal" element={<Legal />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </ScanModalProvider>
      </ScanProvider>
    </BrowserRouter>
  )
}
