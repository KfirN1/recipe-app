import type { ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import ContinueFromSafari from './ContinueFromSafari'

// Line icons drawn with currentColor, so they take the tab's color (teal when active).
const icons: Record<string, ReactNode> = {
  book: (
    <>
      <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
    </>
  ),
  add: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="20" r="1.2" />
      <circle cx="18" cy="20" r="1.2" />
      <path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 7H6" />
    </>
  ),
  settings: (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
}

const tabs = [
  { to: '/', label: 'מתכונים', icon: 'book' },
  { to: '/add', label: 'הוספה', icon: 'add' },
  { to: '/shopping', label: 'קניות', icon: 'cart' },
  { to: '/settings', label: 'הגדרות', icon: 'settings' },
]

export default function Layout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <main className="flex-1 px-4 pb-28 pt-4">
        <ContinueFromSafari />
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
                  `flex min-h-14 flex-col items-center gap-0.5 py-1.5 text-xs ${isActive ? 'font-semibold text-brand-700' : 'text-stone-500'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-8 w-14 items-center justify-center rounded-full ${isActive ? 'bg-brand-100' : ''}`}
                      aria-hidden
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={isActive ? 2.2 : 1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        {icons[t.icon]}
                      </svg>
                    </span>
                    {t.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
