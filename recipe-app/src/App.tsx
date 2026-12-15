import { lazy, Suspense, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import Layout from './components/Layout'
import Home from './pages/Home'

// Home loads with the app; every other page is its own chunk (the service worker precaches them all).
const RecipeView = lazy(() => import('./pages/RecipeView'))
const RecipeEdit = lazy(() => import('./pages/RecipeEdit'))
const AddFromLink = lazy(() => import('./pages/AddFromLink'))
const CookMode = lazy(() => import('./pages/CookMode'))
const Shopping = lazy(() => import('./pages/Shopping'))
const Settings = lazy(() => import('./pages/Settings'))
const Privacy = lazy(() => import('./pages/Privacy'))
const InstallHelp = lazy(() => import('./pages/InstallHelp'))
const SharedRecipe = lazy(() => import('./pages/SharedRecipe'))
const SharedShoppingList = lazy(() => import('./pages/SharedShoppingList'))
const Welcome = lazy(() => import('./components/Welcome'))

const WELCOME_KEY = 'welcome-seen'
function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1'
  } catch {
    return true
  }
}

/** Settings → "איך זה עובד": the same tour, back to Settings at the end. */
function WelcomeAgain() {
  const navigate = useNavigate()
  return <Welcome onDone={() => navigate(-1)} />
}

const loading = <p className="p-8 text-center text-stone-500">טוען…</p>

// All routes live here (set in the scaffold) so parallel tracks never edit this file.
// Owner of each page: A = import & share, B = recipes & settings, C = cooking & shopping & install.

function Gate() {
  const { loading: authLoading, error, session } = useAuth()
  // First run: the short tour, once (also when the app opens on a shared link).
  const [showWelcome, setShowWelcome] = useState(() => !welcomeSeen())
  const doneWelcome = () => {
    try {
      localStorage.setItem(WELCOME_KEY, '1')
    } catch {
      /* private mode: shows again next time, harmless */
    }
    setShowWelcome(false)
  }
  if (authLoading) return loading
  if (error || !session)
    return <p className="p-8 text-center text-red-700">לא הצלחנו להתחבר לשרת. בדוק את החיבור לאינטרנט ונסה שוב.</p>

  return (
    <Suspense fallback={loading}>
    {showWelcome && <Welcome onDone={doneWelcome} />}
    <Routes>
      <Route path="/welcome" element={<WelcomeAgain />} /> {/* the tour again, from Settings */}
      <Route path="/cook/:id" element={<CookMode />} /> {/* C, full screen, no nav */}
      <Route element={<Layout />}>
        <Route index element={<Home />} /> {/* B */}
        <Route path="/recipe/:id" element={<RecipeView />} /> {/* B */}
        <Route path="/recipe/:id/edit" element={<RecipeEdit />} /> {/* B */}
        <Route path="/new" element={<RecipeEdit />} /> {/* B, accepts NewRecipeRouteState */}
        <Route path="/add" element={<AddFromLink />} /> {/* A, ?url= prefill */}
        <Route path="/s/:token" element={<SharedRecipe />} /> {/* A */}
        <Route path="/shopping" element={<Shopping />} /> {/* C, accepts ShoppingRouteState */}
        <Route path="/l/:token" element={<SharedShoppingList />} /> {/* shared shopping list: join or copy */}
        <Route path="/settings" element={<Settings />} /> {/* B */}
        <Route path="/privacy" element={<Privacy />} /> {/* B */}
        <Route path="/install" element={<InstallHelp />} /> {/* C */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  )
}

/** Android share_target opens `/recipe-app/?url=...&text=...`; move it into the hash route. */
function redirectShareTarget() {
  const params = new URLSearchParams(location.search)
  const shared = params.get('url') || params.get('text')
  if (!shared) return
  const url = shared.match(/https?:\/\/\S+/)?.[0] ?? shared
  history.replaceState(null, '', `${import.meta.env.BASE_URL}#/add?url=${encodeURIComponent(url)}`)
}
redirectShareTarget()

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Gate />
      </HashRouter>
    </AuthProvider>
  )
}
