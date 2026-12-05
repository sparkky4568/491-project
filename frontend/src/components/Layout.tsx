import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { hrefFor, type Route } from '../lib/router'
import { ConnectionIndicator } from './ConnectionIndicator'
import { Icon } from './Icon'
import { focusRing } from './ui'

/** Alex's how-to guide (a claude.ai doc). People need access to it there, via the doc's Share button. */
const GUIDE_URL = 'https://claude.ai/artifact/ApSMt4WjaMBGZEoxzYjg6H'

/**
 * 'practice': keyword-rule practice scores (or the Score page in demo mode).
 * 'mock': a loaded or scored file marked is_mock (invented data). null: nothing made-up on screen.
 */
export type DemoNotice = 'practice' | 'mock' | null

/**
 * Call useDemoNotice('practice' | 'mock') whenever practice or made-up (is_mock) scores are on screen.
 * The page's Band then shows the notice in full, and the sticky top bar repeats it in short once the
 * band has scrolled away, so it is always on screen exactly once. Never remove it while such scores are visible.
 */
const DemoNoticeContext = createContext<(notice: DemoNotice) => void>(() => {})
const DemoNoticeValue = createContext<DemoNotice>(null)
const BandVisibleContext = createContext<(visible: boolean) => void>(() => {})

export function useDemoNotice(notice: DemoNotice) {
  const set = useContext(DemoNoticeContext)
  useEffect(() => {
    set(notice)
    return () => set(null)
  }, [notice, set])
}

const NOTICE_COPY: Record<Exclude<DemoNotice, null>, { lead: string; rest: string; short: string; mobile: string }> = {
  practice: {
    lead: 'Practice score.',
    rest: 'Keyword rules running in this browser, not the real AI scorer.',
    short: 'Practice score',
    mobile: 'Keyword rules, not the real AI scorer.',
  },
  mock: {
    lead: 'Mock data.',
    rest: 'This file is marked is_mock, so its scores are made up.',
    short: 'Mock data',
    mobile: 'Marked is_mock, so the scores are made up.',
  },
}

/** The demo notice, in full, for the bottom row of a Band. Renders nothing when no notice is set. */
export function BandNotice({ className = '' }: { className?: string }) {
  const notice = useContext(DemoNoticeValue)
  if (!notice) return null
  const copy = NOTICE_COPY[notice]
  return (
    <p
      role="note"
      aria-label={notice === 'practice' ? 'Practice score notice' : 'Mock data notice'}
      className={`flex items-start gap-2 type-small text-notice ${className}`}
    >
      <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <strong className="font-semibold">{copy.lead}</strong> <span className="max-sm:hidden">{copy.rest}</span>
        <span className="sm:hidden">{copy.mobile}</span>
      </span>
    </p>
  )
}

/**
 * The deep navy band at the top of every page. It continues the top bar, so the nav, the page title,
 * its key numbers and its tabs read as one block above the light body.
 */
export function Band({ children }: { children: ReactNode }) {
  const setVisible = useContext(BandVisibleContext)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '-56px 0px 0px 0px' })
    io.observe(el)
    return () => {
      io.disconnect()
      setVisible(true)
    }
  }, [setVisible])
  return (
    <section ref={ref} className="relative overflow-hidden bg-band text-on-dark">
      <BandContours />
      <div className="relative px-4 sm:px-6 lg:px-10">{children}</div>
    </section>
  )
}

/** The light body under a Band. */
export function PageBody({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-4 pt-5 pb-12 sm:px-6 lg:px-10 ${className}`}>{children}</div>
}

/** Faint contour lines in the band's top-right corner. Decoration only. */
function BandContours() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute -top-8 -right-10 opacity-[0.14] max-md:hidden"
      width="620"
      height="420"
      viewBox="0 0 620 420"
      fill="none"
      stroke="#8EA2FF"
      strokeWidth="1"
    >
      <path d="M40 380 C140 300 220 330 300 250 S460 160 600 120" />
      <path d="M60 400 C160 320 240 352 320 272 S480 182 620 142" />
      <path d="M20 360 C120 280 200 308 280 228 S440 138 580 98" />
      <path d="M80 420 C180 340 260 374 340 294 S500 204 640 164" />
      <path d="M0 340 C100 260 180 286 260 206 S420 116 560 76" />
      <path d="M100 440 C200 360 280 396 360 316 S520 226 660 186" />
      <path d="M-20 320 C80 240 160 264 240 184 S400 94 540 54" />
    </svg>
  )
}

const NAV: Array<{ page: 'runs' | 'score'; label: string }> = [
  { page: 'runs', label: 'Runs' },
  { page: 'score', label: 'Score a call' },
]

function navItemClass(active: boolean) {
  return `inline-flex h-9 items-center gap-1.5 rounded-md px-3 type-small-strong transition ${focusRing} ${
    active ? 'bg-white/10 text-white' : 'text-on-dark-2 hover:text-white'
  }`
}

function Logo() {
  return (
    <a href={hrefFor({ page: 'runs' })} className={`flex items-center gap-2.5 rounded-md ${focusRing}`}>
      <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-md bg-brand">
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12 L7 2 L12 12" />
          <path d="M4.4 8 H9.6" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-white">AVEN Scorer</span>
    </a>
  )
}

function NavItems({ route, onNavigate, stacked = false }: { route: Route; onNavigate?: () => void; stacked?: boolean }) {
  const current = route.page === 'session' ? 'runs' : route.page
  return (
    <ul className={stacked ? 'space-y-1' : 'flex items-center gap-1'}>
      {NAV.map((item) => {
        const active = current === item.page
        return (
          <li key={item.page}>
            <a
              href={hrefFor({ page: item.page })}
              aria-current={active ? 'page' : undefined}
              className={navItemClass(active)}
              onClick={onNavigate}
            >
              {item.label}
            </a>
          </li>
        )
      })}
      <li>
        <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer" className={navItemClass(false)}>
          Guide
          <Icon name="external" className="h-3 w-3" />
          <span className="sr-only">(opens the team guide in a new tab)</span>
        </a>
      </li>
    </ul>
  )
}

export function Layout({ route, children }: { route: Route; children: ReactNode }) {
  const [demo, setDemo] = useState<DemoNotice>(null)
  const [bandVisible, setBandVisible] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  // Hash navigation keeps the old scroll position; start each page (and each session) at the top.
  // Tab changes inside a session keep their place.
  const pageKey = route.page === 'session' ? `session:${route.sessionId}` : route.page
  // On a page change (not the first load), move focus to <main> so keyboard and screen reader
  // users start on the new page. <main> has tabIndex -1 and no outline, so mouse users see nothing.
  const firstPage = useRef(true)
  useEffect(() => {
    window.scrollTo(0, 0)
    if (firstPage.current) {
      firstPage.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [pageKey])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <DemoNoticeContext.Provider value={setDemo}>
      <DemoNoticeValue.Provider value={demo}>
        <BandVisibleContext.Provider value={setBandVisible}>
          <a
            href="#main"
            onClick={(e) => {
              e.preventDefault()
              mainRef.current?.focus()
            }}
            className="sr-only z-50 rounded-md bg-surface px-3 py-2 type-small-strong text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
          >
            Skip to main content
          </a>

          <div className="min-h-screen">
            <header className="sticky top-0 z-40 bg-band text-on-dark">
              <div className="flex h-14 items-center gap-6 border-b border-white/10 px-4 sm:px-6 lg:px-10">
                <Logo />
                <nav aria-label="Main" className="max-md:hidden">
                  <NavItems route={route} />
                </nav>
                <div className="ml-auto flex items-center gap-4">
                  {demo && !bandVisible && (
                    <span
                      role="note"
                      className="inline-flex items-center gap-1.5 rounded-full border border-notice/40 px-2.5 py-1 type-caption text-notice"
                    >
                      <Icon name="info" className="h-3.5 w-3.5" />
                      {NOTICE_COPY[demo].short}
                      <span className="sr-only">: {NOTICE_COPY[demo].rest}</span>
                    </span>
                  )}
                  <ConnectionIndicator onDark />
                  <button
                    ref={menuButton}
                    type="button"
                    aria-expanded={menuOpen}
                    aria-controls="mobile-nav"
                    onClick={() => setMenuOpen((o) => !o)}
                    className={`flex h-11 w-11 items-center justify-center rounded-md text-white hover:bg-white/10 md:hidden ${focusRing}`}
                  >
                    <Icon name={menuOpen ? 'x' : 'menu'} className="h-6 w-6" />
                    <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
                  </button>
                </div>
              </div>
              {menuOpen && (
                <nav id="mobile-nav" aria-label="Main" className="border-b border-white/10 px-4 pt-2 pb-4 md:hidden">
                  <NavItems route={route} onNavigate={() => setMenuOpen(false)} stacked />
                  <p className="mt-4 px-3 type-caption text-on-dark-muted">
                    Student capstone prototype. Do not paste real member data.
                  </p>
                </nav>
              )}
            </header>

            <main id="main" ref={mainRef} tabIndex={-1} className="outline-none">
              {children}
            </main>
            <footer className="px-4 pb-8 type-caption text-muted sm:px-6 lg:px-10">
              Student capstone prototype. Do not paste real member data.
            </footer>
          </div>
        </BandVisibleContext.Provider>
      </DemoNoticeValue.Provider>
    </DemoNoticeContext.Provider>
  )
}
