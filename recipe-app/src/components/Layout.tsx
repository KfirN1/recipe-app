import { NavLink, Outlet } from 'react-router-dom'

const tabs = [
  { to: '/', label: 'מתכונים', icon: '📖' },
  { to: '/add', label: 'הוספה', icon: '➕' },
  { to: '/shopping', label: 'קניות', icon: '🛒' },
  { to: '/settings', label: 'הגדרות', icon: '⚙️' },
]

export default function Layout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <main className="flex-1 px-4 pb-28 pt-4">
        <Outlet />
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="mx-auto flex max-w-2xl">
          {tabs.map((t) => (
            <li key={t.to} className="flex-1">
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2 text-xs ${isActive ? 'text-brand-700 font-semibold' : 'text-stone-500'}`
                }
              >
                <span className="text-xl" aria-hidden>
                  {t.icon}
                </span>
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
