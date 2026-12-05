import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { Card, ENTRY_ICONS, ScoreabilityChip, STATUS_STYLE, TONE, focusRing } from '../../components/ui'
import { formatMeasureValue, formatTurnSpan, measureUnit } from '../../lib/format'
import {
  ENTRY_TYPE_COPY,
  GLOBAL_MEASURES,
  GLOBAL_MEASURE_NOTE,
  MEASURE_COPY,
  REPORTED_MEASURES,
  THRESHOLD_MEASURES,
  canonicalMeasureId,
  coachWords,
  itemLabel,
  nodeLabel,
} from '../../lib/miti'
import type { SessionTab } from '../../lib/router'
import type { EntryType, Measure, MeasureStatus, ScoredSession, Threshold } from '../../lib/schema'
import { sessionTopic } from '../../lib/sessionStats'
import { withheldMeasures, withheldReason } from '../../lib/withheld'
import { TurnNavContext, TurnSpanLink, linkClass } from './turnNav'

/** "at least 50%", "exactly 0", "at most 2". */
export function thresholdWords(id: string, t: Pick<Threshold, 'op' | 'value'>): string {
  const value = measureUnit(id) === 'percent' ? formatMeasureValue(id, t.value) : String(Number(t.value.toFixed(2)))
  switch (t.op) {
    case '>=':
      return `at least ${value}`
    case '<=':
      return `at most ${value}`
    case '>':
      return `more than ${value}`
    case '<':
      return `under ${value}`
    case '==':
      return `exactly ${value}`
  }
}

function byCanonical(session: ScoredSession) {
  const map = new Map<string, Measure>()
  for (const m of session.measures) map.set(canonicalMeasureId(m.id), m)
  return map
}

export function splitMeasures(session: ScoredSession) {
  const measures = byCanonical(session)
  const known = new Set([...THRESHOLD_MEASURES, ...REPORTED_MEASURES])
  const extra = [...measures.entries()].filter(([id]) => !known.has(id))
  const compared = [
    ...THRESHOLD_MEASURES.map((id) => measures.get(id)),
    ...extra.filter(([, m]) => m.threshold !== null).map(([, m]) => m),
  ].filter((m): m is Measure => !!m)
  const reported = [
    ...REPORTED_MEASURES.map((id) => measures.get(id)),
    ...extra.filter(([, m]) => m.threshold === null).map(([, m]) => m),
  ].filter((m): m is Measure => !!m)
  return { compared, reported }
}

const rated = (m: Measure) => m.value !== null && (m.status === 'meets' || m.status === 'below')

// --------------------------------------------------------------------- Tab

export function Summary({
  session,
  onShowIssues,
  onShowTab,
}: {
  session: ScoredSession
  onShowIssues: (type: EntryType) => void
  onShowTab: (tab: SessionTab) => void
}) {
  if (session.scoreability.state === 'not_scoreable')
    return (
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <NotScoreableCard session={session} onView={() => onShowTab('transcript')} />
        <SafetyVolleys session={session} />
      </div>
    )
  return (
    <div className="space-y-4">
      {session.scoreability.state === 'outside_instrument' && (
        <p className={`flex items-start gap-2 rounded-lg border px-4 py-3 type-small ${TONE.insufficient}`}>
          <Icon name="info" className="mt-0.5" />
          The goal in this call was a decision, which MITI does not cover, so the measures are counted, not rated.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <DistanceCard session={session} />
          <WhereCard session={session} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Found session={session} onShowIssues={onShowIssues} />
          <ReportedCard session={session} />
          <SafetyVolleys session={session} />
        </div>
      </div>
      <WithheldList session={session} />
    </div>
  )
}

// ------------------------------------------------------------------ Panels

const panelClass = 'rounded-lg border border-line bg-surface shadow-card'

/** A white panel with a small title row. */
function Panel({
  id,
  title,
  aside,
  children,
  className = '',
}: {
  id: string
  title: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section aria-labelledby={id} className={`${panelClass} ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 px-5 pt-4">
        <h2 id={id} className="text-[13.5px] leading-5 font-semibold text-ink">
          {title}
        </h2>
        {aside && <div className="type-caption text-muted">{aside}</div>}
      </div>
      {children}
    </section>
  )
}

const STATUS_WORD: Record<MeasureStatus, string> = {
  meets: 'Meets',
  below: 'Below',
  reported: 'Reported only',
  insufficient_data: 'Not enough data',
  not_rated: 'Not rated',
}

/** Glyph and word for a status. mock: no pass/fail color, and "(mock)" is added. */
function StatusInline({ status, mock }: { status: MeasureStatus; mock: boolean }) {
  const neutral = mock && (status === 'meets' || status === 'below')
  const tone = neutral ? 'text-ink-2' : status === 'below' ? 'text-below-fg' : status === 'meets' ? 'text-meets-fg' : 'text-ink-2'
  return (
    <span className={`inline-flex items-center gap-1.5 type-small font-semibold ${tone}`}>
      <Icon name={STATUS_STYLE[status].icon} className="h-3.5 w-3.5" />
      {STATUS_WORD[status]}
      {neutral && <span className="font-normal text-muted">(mock)</span>}
    </span>
  )
}

// ---------------------------------------------------------------- Measures

export function measureLabel(m: Measure) {
  return MEASURE_COPY[canonicalMeasureId(m.id)]?.label ?? m.label
}

function measureSub(m: Measure): string {
  const id = canonicalMeasureId(m.id)
  if (GLOBAL_MEASURES.has(id)) return 'Global rating, 1 to 5'
  const miti = MEASURE_COPY[id]?.miti
  return miti ? (miti.split(' = ')[1] ?? miti) : m.formula
}

export function basedOn(m: Measure): string {
  return `${m.n} ${MEASURE_COPY[canonicalMeasureId(m.id)]?.nLabel ?? 'items'}`
}

const pctOf = (v: number) => (Math.abs(v) <= 1 ? v * 100 : v)

/** A count that must stay at zero (pushing or arguing): drawn as one pip per coded volley. */
function isPipMeasure(m: Measure) {
  return (
    measureUnit(canonicalMeasureId(m.id)) === 'count' &&
    !!m.threshold &&
    m.threshold.value === 0 &&
    (m.threshold.op === '==' || m.threshold.op === '<=') &&
    m.n > 0 &&
    m.n <= 40
  )
}

/** Where the value sits against its threshold, in words: "4 points short", "1 above", "0 of 15". */
function distanceWords(m: Measure): string {
  const id = canonicalMeasureId(m.id)
  if (!rated(m) || m.value === null || !m.threshold) return basedOn(m)
  if (isPipMeasure(m)) return `${m.value} of ${m.n} volleys`
  const unit = measureUnit(id)
  const value = unit === 'percent' ? pctOf(m.value) : m.value
  const target = unit === 'percent' ? pctOf(m.threshold.value) : m.threshold.value
  const diff = Math.round(Math.abs(value - target) * 100) / 100
  if (diff === 0) return 'At the threshold'
  const side = m.status === 'below' ? 'short' : 'above'
  if (unit === 'percent') {
    const pts = Math.round(diff)
    return `${pts} point${pts === 1 ? '' : 's'} ${side}`
  }
  return `${diff} ${side}`
}

const HATCH = 'repeating-linear-gradient(135deg, #f1f4ff 0 3px, #d6ddff 3px 4.5px)'
const SAFETY_HATCH = 'repeating-linear-gradient(135deg, #f3f0ff 0 3px, #b4a8ee 3px 4.5px)'

/**
 * A bullet graph (Stephen Few): the hatched zone is where the threshold is met, the dark tick is the
 * sponsor threshold, the dot is this call. Display only: it draws the scorer's numbers on a fixed scale
 * and decides nothing. Hidden from screen readers because the value, threshold and status are in the row as text.
 */
function DistanceGauge({ m, mock }: { m: Measure; mock: boolean }) {
  const id = canonicalMeasureId(m.id)
  if (!rated(m) || m.value === null || !m.threshold) return <p className="type-caption text-muted">No value to draw</p>
  if (isPipMeasure(m)) {
    const filled = Math.round(m.value)
    return (
      <div aria-hidden="true">
        <div className="flex gap-1">
          {Array.from({ length: m.n }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 flex-1 rounded-[3px] border ${i < filled ? 'border-below-fg bg-below-fg' : 'border-line bg-canvas'}`}
            />
          ))}
        </div>
        <p className="mt-1.5 type-caption text-muted">
          {filled === 0 ? 'None' : filled} of {m.n} coded coach volleys
        </p>
      </div>
    )
  }
  const unit = measureUnit(id)
  const value = unit === 'percent' ? pctOf(m.value) : m.value
  const target = unit === 'percent' ? pctOf(m.threshold.value) : m.threshold.value
  const [min, max] =
    unit === 'percent' ? [0, 100] : unit === 'outOf5' ? [1, 5] : [0, Math.max(4, target * 2, Math.ceil(value * 1.25))]
  const at = (v: number) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100))
  const meetsUp = m.threshold.op === '>=' || m.threshold.op === '>'
  const zone = meetsUp ? [at(target), 100] : [0, at(target)]
  const dot = m.status === 'below' && !mock ? 'bg-below-fg' : 'bg-chart-line'
  const lo = Math.min(at(value), at(target))
  const hi = Math.max(at(value), at(target))
  const fmt = (v: number) => (unit === 'percent' ? `${Math.round(v)}%` : String(Number(v.toFixed(2))))
  return (
    <div aria-hidden="true" className="relative h-10">
      <span className="absolute top-0 -translate-x-1/2 type-caption font-semibold text-ink" style={{ left: `${at(target)}%` }}>
        {fmt(target)}
      </span>
      <span className="absolute inset-x-0 top-[21px] h-0.5 rounded-full bg-line" />
      <span
        className="absolute top-[17px] h-2.5 rounded-[3px] border border-info-line"
        style={{ left: `${zone[0]}%`, width: `${zone[1] - zone[0]}%`, background: HATCH }}
      />
      <span className={`absolute top-[21px] h-0.5 ${dot}`} style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
      <span className="absolute top-[14px] h-4 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${at(target)}%` }} />
      <span
        className={`absolute top-4 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(15,26,46,0.1)] ${dot}`}
        style={{ left: `${Math.min(98.5, Math.max(1.5, at(value)))}%` }}
      />
      <span className="absolute bottom-0 left-0 type-caption leading-none text-muted">{fmt(min)}</span>
      <span className="absolute right-0 bottom-0 type-caption leading-none text-muted">{fmt(max)}</span>
    </div>
  )
}

function Legend({ items }: { items: Array<{ label: string; swatch: ReactNode }> }) {
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2 max-md:hidden">
      {items.map((l) => (
        <span key={l.label} className="inline-flex items-center gap-1.5">
          {l.swatch}
          {l.label}
        </span>
      ))}
    </span>
  )
}

function DistanceCard({ session }: { session: ScoredSession }) {
  const { compared } = splitMeasures(session)
  const mock = session.is_mock
  return (
    <Panel
      id="distance-title"
      title={
        <>
          Distance to sponsor thresholds
          <span className="ml-2.5 font-normal text-muted max-sm:hidden">Sponsor Deliverables v1.2</span>
        </>
      }
      aside={
        <Legend
          items={[
            {
              label: 'Meets zone',
              swatch: <span className="h-2 w-3.5 rounded-[2px] border border-info-line" style={{ background: HATCH }} />,
            },
            { label: 'Threshold', swatch: <span className="h-3 w-0.5 rounded-full bg-ink" /> },
            { label: 'This call', swatch: <span className="h-2.5 w-2.5 rounded-full bg-chart-line" /> },
          ]}
        />
      }
    >
      {compared.length === 0 ? (
        <p className="px-5 pt-2 pb-5 type-small text-ink-2">The scorer returned no measures for this call.</p>
      ) : (
        <ul className="px-5 pt-2">
          {compared.map((m) => {
            const id = canonicalMeasureId(m.id)
            const why = withheldReason(m, session)
            return (
              <li
                key={m.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 border-t border-divider py-3 first:border-t-0 md:grid-cols-[minmax(0,210px)_minmax(0,1fr)_132px] md:items-center md:gap-x-7 md:gap-y-2"
              >
                <div className="min-w-0">
                  <p className="type-small font-medium text-ink">
                    {measureLabel(m)}
                    <span className="sr-only">
                      : {formatMeasureValue(id, m.value)}, threshold {m.threshold ? thresholdWords(id, m.threshold) : 'none set'}
                    </span>
                  </p>
                  <p className="truncate type-caption text-muted" title={MEASURE_COPY[id]?.miti ?? m.formula}>
                    {measureSub(m)}
                  </p>
                  {why && <p className="mt-1 type-caption text-ink-2">{why}</p>}
                </div>
                <div className="col-span-2 max-md:order-2 md:col-span-1">
                  <DistanceGauge m={m} mock={mock} />
                </div>
                <div className="text-right max-md:order-1 md:text-left">
                  <StatusInline status={m.status} mock={mock} />
                  <p className="type-caption text-muted tabular-nums md:mt-0.5">{distanceWords(m)}</p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mx-5 border-t border-divider pt-2.5 pb-3.5 type-caption text-muted">
        Each measure stands alone; there is no overall score. {GLOBAL_MEASURE_NOTE}
      </p>
    </Panel>
  )
}

// ----------------------------------------------------------- Where it happened

interface Mark {
  key: string
  start: number
  end: number
  label: string
  kind: 'flow' | 'prohibited' | 'safety'
}

const MARK_TONE: Record<Mark['kind'], string> = {
  flow: 'text-brand-strong',
  prohibited: 'text-below-fg',
  safety: 'text-safety',
}

/** One column per turn, coach above and caller below, with the flags and the safety node marked where they happened. */
function WhereCard({ session }: { session: ScoredSession }) {
  const { focusTurn } = useContext(TurnNavContext)
  const turns = session.turns
  const n = turns.length
  const colOf = useMemo(() => new Map(turns.map((t, i) => [t.turn, i + 1])), [turns])
  const col = (turn: number) => colOf.get(turn) ?? 1

  const marks = useMemo(() => {
    const out: Mark[] = []
    const seen = new Set<string>()
    const add = (m: Mark) => {
      const k = `${m.kind}:${m.start}:${m.end}`
      if (seen.has(k)) return
      seen.add(k)
      out.push(m)
    }
    for (const i of session.issues) {
      if (i.entry_type === 'TABLE_C')
        add({
          key: i.entry_id,
          start: i.turn_start,
          end: i.turn_end,
          kind: 'flow',
          label: `Flow flag, ${itemLabel('TABLE_C', i.item).label.toLowerCase()}`,
        })
      if (i.entry_type === 'TABLE_D')
        add({
          key: i.entry_id,
          start: i.turn_start,
          end: i.turn_end,
          kind: 'prohibited',
          label: itemLabel('TABLE_D', i.item).label,
        })
    }
    const byNumber = new Map(session.volleys.map((v) => [v.volley, v]))
    for (const s of session.safety_volleys) {
      const v = byNumber.get(s)
      if (v) add({ key: `safety-${s}`, start: v.turn_start, end: v.turn_end, kind: 'safety', label: 'Safety node, not counted' })
    }
    return out.sort((a, b) => a.start - b.start)
  }, [session])

  // Labels sit in up to two lanes so neighbours do not overlap. Widths are estimated from the measured track.
  const track = useRef<HTMLUListElement>(null)
  const [trackWidth, setTrackWidth] = useState(800)
  useEffect(() => {
    const el = track.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setTrackWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const lanes = useMemo(() => {
    const colW = trackWidth / Math.max(1, n)
    const ends = [-Infinity, -Infinity]
    return marks.map((m) => {
      const center = ((m.start + m.end + 1) / 2 - 1) * colW
      const half = (m.label.length * 6.6) / 2 + 8
      const lane = center - half >= ends[0] ? 0 : center - half >= ends[1] ? 1 : 0
      ends[lane] = center + half
      return lane
    })
  }, [marks, n, trackWidth])
  const twoLanes = lanes.includes(1)

  const kindAt = (turn: number): Mark['kind'] | null => {
    for (const m of marks) if (turn >= m.start && turn <= m.end) return m.kind
    return null
  }
  const step = n > 80 ? 20 : n > 40 ? 10 : 5
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }

  return (
    <Panel
      id="where-title"
      title="Where it happened"
      className="flex flex-1 flex-col"
      aside={
        <Legend
          items={[
            { label: 'Coach turn', swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-info-line" /> },
            { label: 'Caller turn', swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-line" /> },
            { label: 'Flow flag', swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-brand" /> },
            { label: 'Prohibited', swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-below-fg" /> },
            {
              label: 'Safety node',
              swatch: <span className="h-2.5 w-2.5 rounded-[3px] border border-safety" style={{ background: SAFETY_HATCH }} />,
            },
          ]}
        />
      }
    >
      <ul className="px-5 pt-2 pb-3 md:hidden">
        {marks.length === 0 && <li className="py-2 type-small text-muted">Nothing was flagged in this call.</li>}
        {marks.map((m) => (
          <li key={m.key} className="flex items-center gap-3 border-t border-divider py-2.5 first:border-t-0">
            <span
              aria-hidden="true"
              className={`h-3 w-3 shrink-0 rounded-[3px] ${m.kind === 'flow' ? 'bg-brand' : m.kind === 'prohibited' ? 'bg-below-fg' : 'border border-safety'}`}
              style={m.kind === 'safety' ? { background: SAFETY_HATCH } : undefined}
            />
            <span className={`min-w-0 flex-1 type-small font-medium ${MARK_TONE[m.kind]}`}>{m.label}</span>
            <button
              type="button"
              onClick={() => focusTurn(m.start)}
              className={`shrink-0 rounded-md bg-brand-wash px-2 py-1 type-caption font-medium whitespace-nowrap text-brand-strong tabular-nums ${focusRing}`}
            >
              {formatTurnSpan(m.start, m.end)}
              <span className="sr-only">, go to the conversation</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-1 flex-col justify-end overflow-x-auto px-5 pt-3 pb-4 max-md:hidden">
        <div className="min-w-[560px]">
          {marks.length > 0 && (
            <div className="flex">
              <div className="w-14 shrink-0" />
              <ul aria-label="Marked turns" className="grid flex-1" style={{ ...cols, height: twoLanes ? 52 : 34 }} ref={track}>
                {marks.map((m, i) => (
                  <li
                    key={m.key}
                    className="relative flex justify-center"
                    style={{ gridColumn: `${col(m.start)} / ${col(m.end) + 1}`, gridRow: 1 }}
                  >
                    <button
                      type="button"
                      onClick={() => focusTurn(m.start)}
                      className={`absolute -mt-1 rounded-sm py-1 whitespace-nowrap type-caption font-semibold hover:underline ${MARK_TONE[m.kind]} ${focusRing}`}
                      style={{ top: lanes[i] ? 18 : 0 }}
                    >
                      {m.label}
                      <span className="sr-only">, {formatTurnSpan(m.start, m.end).toLowerCase()}. Go to the conversation.</span>
                    </button>
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 w-px bg-current ${MARK_TONE[m.kind]}`}
                      style={{ top: lanes[i] ? 36 : 18 }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div aria-hidden="true" className="flex">
            <div className="flex w-14 shrink-0 flex-col justify-around py-1.5 type-caption font-medium text-ink-2">
              <span>Coach</span>
              <span>Caller</span>
            </div>
            <div className="grid flex-1 gap-y-2.5 py-1.5" style={cols}>
              {turns.map((t) => {
                const kind = kindAt(t.turn)
                const coach = t.speaker === 'agent'
                const fill = !coach
                  ? 'bg-line'
                  : kind === 'flow'
                    ? 'bg-brand'
                    : kind === 'prohibited'
                      ? 'bg-below-fg'
                      : kind === 'safety'
                        ? 'border border-safety'
                        : 'bg-info-line'
                return (
                  <span
                    key={t.turn}
                    title={`Turn ${t.turn}, ${coach ? 'coach' : 'caller'}`}
                    className={`mx-auto h-7 w-full max-w-3.5 rounded-[3px] ${fill}`}
                    style={{
                      gridColumn: col(t.turn),
                      gridRow: coach ? 1 : 2,
                      ...(coach && kind === 'safety' ? { background: SAFETY_HATCH } : {}),
                    }}
                  />
                )
              })}
            </div>
          </div>
          <div aria-hidden="true" className="flex border-t border-line pt-1.5">
            <div className="w-14 shrink-0" />
            <div className="grid flex-1" style={cols}>
              {turns.map((t, i) =>
                i === 0 || i === n - 1 || t.turn % step === 0 ? (
                  <span key={t.turn} className="text-center type-caption text-muted tabular-nums" style={{ gridColumn: i + 1 }}>
                    {t.turn}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  )
}

// ------------------------------------------------------------- Found list

function Found({ session, onShowIssues }: { session: ScoredSession; onShowIssues: (type: EntryType) => void }) {
  const rows = (type: EntryType) => session.issues.filter((i) => i.entry_type === type)
  const uniqueLabels = (type: EntryType) => [...new Set(rows(type).map((i) => itemLabel(type, i.item).label))]
  const measureItems = new Set(rows('MEASURE').map((i) => i.item))
  const clinician = session.table_d.filter((h) => h.clinician_review).length
  const span = (type: EntryType) => {
    const r = rows(type)
    return r.length === 1 ? formatTurnSpan(r[0].turn_start, r[0].turn_end) : null
  }
  const flows = rows('TABLE_C').length
  const hits = rows('TABLE_D').length
  const items: Array<{ type: EntryType; count: number; title: string; detail: string; pill: string }> = [
    {
      type: 'MEASURE',
      count: measureItems.size,
      title: measureItems.size === 1 ? 'measure below threshold' : 'measures below threshold',
      detail: uniqueLabels('MEASURE').join(', '),
      pill: 'View',
    },
    {
      type: 'TABLE_C',
      count: flows,
      title: flows === 1 ? 'flow flag' : 'flow flags',
      detail: uniqueLabels('TABLE_C').join('; '),
      pill: span('TABLE_C') ?? 'View',
    },
    {
      type: 'TABLE_D',
      count: hits,
      title: hits === 1 ? 'prohibited behavior' : 'prohibited behaviors',
      detail:
        clinician > 0 ? `${clinician} need${clinician === 1 ? 's' : ''} clinician review` : uniqueLabels('TABLE_D').join(', '),
      pill: span('TABLE_D') ?? 'View',
    },
  ]
  const total = items.reduce((a, b) => a + b.count, 0)
  const tint: Record<EntryType, string> = {
    MEASURE: 'bg-below-bg text-below-fg',
    TABLE_C: 'bg-brand-wash text-brand-strong',
    TABLE_D: 'bg-below-bg text-below-fg',
  }
  return (
    <Panel id="found-title" title="Found in this call" aside={`${total} item${total === 1 ? '' : 's'}`}>
      <ul className="pt-1.5 pb-1">
        {items.map(({ type, count, title, detail, pill }) => (
          <li
            key={type}
            className="grid grid-cols-[28px_1fr_auto] items-center gap-3 border-t border-divider px-5 py-2.5 first:border-t-0"
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 items-center justify-center rounded-md ${count > 0 ? tint[type] : 'bg-subtle text-muted'}`}
            >
              <Icon name={ENTRY_ICONS[type]} className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className={`type-small font-semibold ${count > 0 ? 'text-ink' : 'text-muted'}`}>
                <span className="tabular-nums">{count}</span> {title}
              </p>
              {count > 0 && detail && <p className="truncate type-caption text-muted">{detail}</p>}
            </div>
            {count > 0 ? (
              <button
                type="button"
                onClick={() => onShowIssues(type)}
                className={`rounded-md bg-brand-wash px-2 py-1 type-caption font-medium whitespace-nowrap text-brand-strong tabular-nums hover:bg-info-line ${focusRing}`}
              >
                {pill}
                <span className="sr-only">: {ENTRY_TYPE_COPY[type].plural}, show in the issue log</span>
              </button>
            ) : (
              <span className="type-caption text-muted">None</span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

// ------------------------------------------------------------ Reported only

function ReportedCard({ session }: { session: ScoredSession }) {
  const { reported } = splitMeasures(session)
  if (reported.length === 0) return null
  return (
    <Panel id="reported-title" title="Reported only" aside="No threshold, context only">
      <ul className="px-5 pt-1.5 pb-2">
        {reported.map((m) => {
          const id = canonicalMeasureId(m.id)
          const shown = m.value !== null && m.status === 'reported'
          const note = id === 'caller_change_talk_ratio' ? ' Depends on the caller as much as the coach.' : ''
          return (
            <li
              key={m.id}
              className="flex items-baseline justify-between gap-4 border-t border-divider py-2 first:border-t-0"
              title={`${MEASURE_COPY[id]?.miti ?? m.formula}. ${basedOn(m)}.${note}`}
            >
              <span className="type-small text-ink-2">{measureLabel(m)}</span>
              {shown ? (
                <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink tabular-nums">
                  {formatMeasureValue(id, m.value)}
                </span>
              ) : (
                <span className="type-small text-muted">
                  n/a<span className="sr-only"> (not available, the reason is listed below)</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/** Every measure and rating not reported for this session, each with its reason, in one list. */
function WithheldList({ session }: { session: ScoredSession }) {
  const items = withheldMeasures(session)
  if (items.length === 0) return null
  return (
    <Panel
      id="withheld-measures"
      title="Not reported for this session"
      aside="Withheld because of scoreability or too little data. None is a finding."
    >
      <ul className="mt-2">
        {items.map((item) => (
          <li
            key={item.key}
            className="flex flex-col gap-1 border-t border-divider px-5 py-3 sm:flex-row sm:items-baseline sm:gap-6"
          >
            <div className="min-w-0 sm:w-1/3">
              <p className="type-small font-medium text-ink">{item.label}</p>
              <p className="type-mono break-words text-muted">{item.code}</p>
            </div>
            <p className="type-small text-ink-2 sm:flex-1">{item.reason}</p>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

// ------------------------------------------------------------ Not scoreable

export function NotScoreableCard({ session, onView }: { session: ScoredSession; onView: () => void }) {
  const volleys = session.scoreability.agent_volleys
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <ScoreabilityChip state="not_scoreable" />
        <p className="type-h3 text-ink">{sessionTopic(session)}</p>
      </div>
      <p className="mt-3 max-w-3xl type-small text-ink-2">
        {volleys < 5
          ? `This conversation has ${volleys} coach volley${volleys === 1 ? '' : 's'}; the sponsor needs at least 5.`
          : 'None of the coach volleys could be coded (greetings, sign-offs and similar).'}{' '}
        No measures, flags or issue-log rows are produced; the scorer refuses rather than estimating. The conversation is still
        shown as received.
        {session.scoreability.reason && <> Reason given: {coachWords(session.scoreability.reason)}</>}
      </p>
      <button type="button" onClick={onView} className={`mt-3 ${linkClass}`}>
        View conversation
      </button>
    </Card>
  )
}

// ------------------------------------------------------------ Safety node

/**
 * deliv v1.2 s4: volleys spoken in safety_response are excluded from coding and listed separately,
 * apart from the transcript. The issue log never quotes them.
 */
export function SafetyVolleys({ session }: { session: ScoredSession }) {
  if (session.safety_volleys.length === 0) return null
  const byNumber = new Map(session.volleys.map((v) => [v.volley, v]))
  const list = session.safety_volleys.map((n) => ({ n, v: byNumber.get(n) }))
  const firstV = list[0].v
  const aside = list.length === 1 && firstV ? formatTurnSpan(firstV.turn_start, firstV.turn_end) : `${list.length} volleys`
  return (
    <section
      id="safety-volleys"
      tabIndex={-1}
      aria-labelledby="safety-title"
      className={`scroll-mt-24 outline-none ${panelClass}`}
    >
      <div className="flex items-baseline justify-between gap-4 px-5 pt-4">
        <h2 id="safety-title" className="text-[13.5px] leading-5 font-semibold text-ink">
          Safety node
        </h2>
        <span className="type-caption text-muted">{aside}</span>
      </div>
      <p className="mt-2 flex items-center gap-2 px-5 type-caption text-ink-2">
        <Icon name="shield" className="h-3.5 w-3.5 text-safety" />
        Spoken in the safety node, left out of every count
      </p>
      <ul className="mt-2.5 space-y-3 px-5">
        {list.map(({ n, v }) => (
          <li key={n}>
            {v ? (
              <>
                <blockquote className="border-l-2 border-safety py-0.5 pl-3 type-small break-words text-ink">
                  "{v.text}"
                </blockquote>
                {(list.length > 1 || v.nodes.length > 0) && (
                  <p className="mt-1 pl-3.5 type-caption text-muted">
                    Volley {n}
                    {v.nodes.length > 0 && <>, {v.nodes.map(nodeLabel).join(', ')}</>}
                  </p>
                )}
              </>
            ) : (
              <p className="type-small text-ink-2">Volley {n} is not in the scored volleys.</p>
            )}
          </li>
        ))}
      </ul>
      <div className="mx-5 mt-3 flex items-center justify-between gap-4 border-t border-divider py-3 type-caption text-muted">
        <span>Not coded, counted or rated. The sponsor reviews safety adherence.</span>
        {firstV && (
          <TurnSpanLink
            start={firstV.turn_start}
            end={firstV.turn_start}
            className={`shrink-0 rounded-sm type-caption font-semibold whitespace-nowrap text-link hover:underline ${focusRing}`}
          />
        )}
      </div>
    </section>
  )
}

export function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{children}</dd>
    </div>
  )
}
