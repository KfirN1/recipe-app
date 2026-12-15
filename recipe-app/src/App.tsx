import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import Layout from './components/Layout'
import Home from './pages/Home'
import RecipeView from './pages/RecipeView'
import RecipeEdit from './pages/RecipeEdit'
import AddFromLink from './pages/AddFromLink'
import CookMode from './pages/CookMode'
import Shopping from './pages/Shopping'
import Settings from './pages/Settings'
import Privacy from './pages/Privacy'
import InstallHelp from './pages/InstallHelp'
import SharedRecipe from './pages/SharedRecipe'

// All routes live here (set in the scaffold) so parallel tracks never edit this file.
// Owner of each page: A = import & share, B = recipes & settings, C = cooking & shopping & install.

function Gate() {
  const { loading, error, session } = useAuth()
  if (loading) return <p className="p-8 text-center text-stone-500">טוען…</p>
  if (error || !session)
    return <p className="p-8 text-center text-red-700">לא הצלחנו להתחבר לשרת. בדוק את החיבור לאינטרנט ונסה שוב.</p>

  return (
    <Routes>
      <Route path="/cook/:id" element={<CookMode />} /> {/* C, full screen, no nav */}
      <Route element={<Layout />}>
        <Route index element={<Home />} /> {/* B */}
        <Route path="/recipe/:id" element={<RecipeView />} /> {/* B */}
        <Route path="/recipe/:id/edit" element={<RecipeEdit />} /> {/* B */}
        <Route path="/new" element={<RecipeEdit />} /> {/* B, accepts NewRecipeRouteState */}
        <Route path="/add" element={<AddFromLink />} /> {/* A, ?url= prefill */}
        <Route path="/s/:token" element={<SharedRecipe />} /> {/* A */}
        <Route path="/shopping" element={<Shopping />} /> {/* C */}
        <Route path="/settings" element={<Settings />} /> {/* B */}
        <Route path="/privacy" element={<Privacy />} /> {/* B */}
        <Route path="/install" element={<InstallHelp />} /> {/* C */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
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
