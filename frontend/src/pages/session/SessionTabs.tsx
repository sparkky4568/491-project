import { useRef, type KeyboardEvent } from 'react'
import { focusRing } from '../../components/ui'
import type { SessionTab } from '../../lib/router'

export const TAB_LABELS: Record<SessionTab, string> = {
  summary: 'Summary',
  transcript: 'Transcript',
  flow: 'Flow flags',
  clinician: 'Clinician review',
  issues: 'Issue log',
  details: 'Details',
}

export const tabId = (tab: SessionTab) => `tab-${tab}`
export const panelId = (tab: SessionTab) => `panel-${tab}`

/** Roving-tabindex tabs: arrow keys move, Home / End jump. Scrolls sideways on phones, never the page. */
export function SessionTabs({
  tabs,
  active,
  onSelect,
  counts,
}: {
  tabs: SessionTab[]
  active: SessionTab
  onSelect: (tab: SessionTab) => void
  /** Small count badges, e.g. the number of flow flags. */
  counts?: Partial<Record<SessionTab, number>>
}) {
  const refs = useRef(new Map<SessionTab, HTMLButtonElement>())
  function onKey(e: KeyboardEvent) {
    const i = tabs.indexOf(active)
    const next =
      e.key === 'ArrowRight'
        ? tabs[(i + 1) % tabs.length]
        : e.key === 'ArrowLeft'
          ? tabs[(i - 1 + tabs.length) % tabs.length]
          : e.key === 'Home'
            ? tabs[0]
            : e.key === 'End'
              ? tabs[tabs.length - 1]
              : null
    if (!next) return
    e.preventDefault()
    onSelect(next)
    refs.current.get(next)?.focus()
  }
  return (
    <div className="-mx-4 min-w-0 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div role="tablist" aria-label="Session views" className="flex h-11 gap-6" onKeyDown={onKey}>
        {tabs.map((tab) => {
          const selected = tab === active
          return (
            <button
              key={tab}
              ref={(el) => {
                if (el) refs.current.set(tab, el)
                else refs.current.delete(tab)
              }}
              type="button"
              role="tab"
              id={tabId(tab)}
              aria-selected={selected}
              aria-controls={panelId(tab)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(tab)}
              className={`flex shrink-0 items-center gap-1.5 border-b-2 type-small font-medium whitespace-nowrap ${focusRing} ${
                selected ? 'border-brand-soft text-white' : 'border-transparent text-on-dark-2 hover:text-white'
              }`}
            >
              {TAB_LABELS[tab]}
              {counts?.[tab] ? (
                <span className="rounded-full bg-white/12 px-1.5 text-[11px] leading-4 text-white tabular-nums">
                  {counts[tab]}
                  <span className="sr-only"> items</span>
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
