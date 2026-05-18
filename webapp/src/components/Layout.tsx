import { useState, useEffect, useRef } from 'react'
import { NavLink, Link, Outlet } from 'react-router-dom'
import { api } from '../api'
import { useAppState } from '../state-context'
import { Icon } from './icons'
import UpdateBanner from './UpdateBanner'
import ErrorBoundary from './ErrorBoundary'

interface NavItem {
  to: string
  label: string
  icon: string
  end?: boolean
}

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/best', label: 'Best Trades', icon: 'target' },
  { to: '/copy', label: 'Copy Trades', icon: 'copy' },
  { to: '/autopilot', label: 'Autopilot', icon: 'spark' },
  { to: '/markets', label: 'Markets', icon: 'markets' },
  { to: '/learn', label: 'Learn', icon: 'book' },
]

function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="118" fill="#131c31" />
      <path d="M84 172 H300 L368 248 H432 V360 H84 Z" fill="#f2a93b"
        stroke="#f2a93b" strokeWidth="14" strokeLinejoin="round" />
      <path d="M312 250 L362 250 L344 214 L312 214 Z" fill="#131c31" />
      <path d="M116 322 L172 256 L214 296 L286 206" fill="none" stroke="#0b1120"
        strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M244 206 H286 V248" fill="none" stroke="#0b1120"
        strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="172" cy="362" r="54" fill="#0b1120" />
      <circle cx="172" cy="362" r="22" fill="#f2a93b" />
      <circle cx="356" cy="362" r="54" fill="#0b1120" />
      <circle cx="356" cy="362" r="22" fill="#f2a93b" />
    </svg>
  )
}

export default function Layout() {
  const { data } = useAppState()
  const version = data?.version ?? ''
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  // the version we've already shown the banner for — so a dismissed update
  // doesn't keep re-appearing, but a newer version still does
  const notified = useRef<string | null>(null)

  useEffect(() => {
    // check for updates at launch, then every 15 min — so a build that
    // ships while the app is open still pops the dialog, no restart needed
    async function checkUpdate() {
      try {
        const i = await api.updateCheck()
        if (i.update_available && i.latest_label !== notified.current) {
          notified.current = i.latest_label ?? null
          setUpdateVersion(i.latest_label ?? null)
        }
      } catch {
        /* offline or no token — try again next interval */
      }
    }
    checkUpdate()
    const t = setInterval(checkUpdate, 15 * 60 * 1000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1800px] items-center gap-5 px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo />
            <div className="leading-none">
              <div className="font-display text-[15px] font-extrabold text-ink">
                TradeVan
              </div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-ink-faint">
                paper trading
              </div>
            </div>
          </Link>

          <nav className="ml-3 flex items-center gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
                    isActive
                      ? 'bg-surface-2 text-ink'
                      : 'text-ink-dim hover:text-ink hover:bg-surface/60'
                  }`
                }
              >
                <Icon name={n.icon} size={16} />
                <span className="hidden sm:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>

          <span
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-up/30
              bg-up/10 px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-up"
          >
            <span
              className="h-1.5 w-1.5 rounded-full bg-up"
              style={{ animation: 'pulse-dot 2.4s ease-in-out infinite' }}
            />
            PAPER MODE
          </span>

          <NavLink
            to="/settings"
            title="Settings"
            className={({ isActive }) =>
              `flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                isActive
                  ? 'border-ink-faint text-ink'
                  : 'border-border text-ink-dim hover:text-ink hover:border-ink-faint'
              }`
            }
          >
            <Icon name="settings" size={16} />
          </NavLink>
        </div>
      </header>

      {updateVersion && (
        <UpdateBanner
          version={updateVersion}
          onDismiss={() => setUpdateVersion(null)}
        />
      )}

      <main className="mx-auto max-w-[1800px] px-6 py-7 lg:px-8">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="mx-auto max-w-[1800px] px-6 pb-10 pt-2 text-center text-xs text-ink-faint lg:px-8">
        Virtual money · live Polymarket prices · no wallet, no risk.
        Real-money trading stays on the command-line tools.
        {version && <span className="ml-1 opacity-70">· {version}</span>}
      </footer>
    </div>
  )
}
