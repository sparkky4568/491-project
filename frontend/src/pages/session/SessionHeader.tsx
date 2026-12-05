import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { STATUS_STYLE, SourceDot, focusRing } from '../../components/ui'
import { downloadIssueLog } from '../../lib/download'
import { formatDuration, formatMeasureValue, formatTimestamp, measureUnit } from '../../lib/format'
import { SCOREABILITY_COPY, canonicalMeasureId, isInventedSample, sourceLabel } from '../../lib/miti'
import { hrefFor } from '../../lib/router'
import type { RunEntry } from '../../lib/runs'
import type { ScoredSession } from '../../lib/schema'
import { sessionTopic } from '../../lib/sessionStats'
import { basedOn, measureLabel, splitMeasures, thresholdWords } from './Summary'

export function channelLine(session: ScoredSession): string {
  const length = formatDuration(session.duration_sec)
  if (session.channel === 'text') return 'Text, no timings'
  return length ? `Voice, ${length}` : 'Voice'
}

/** Where the scores came from, in words, with the run stamp. */
export function SourceLine({ entry }: { entry: RunEntry }) {
  const { session, origin, fileName } = entry
  const s = session.scorer
  const prompt = s.prompt_versions.volley_coder ?? Object.values(s.prompt_versions)[0]
  const tone = origin === 'practice' || session.is_mock ? 'demo' : 'live'
  const lead =
    origin === 'practice'
      ? 'Practice score: keyword rules in this browser, not aven-scorer.'
      : origin === 'file'
        ? `Scorer output, loaded from ${fileName ?? 'a file'}`
        : origin === 'stored'
          ? `Scorer output, from the scorer API${fileName ? ` (${fileName})` : ''}`
          : origin === 'api'
            ? 'Scored just now by the scorer API'
            : 'Scorer output, pasted as ScoredSession JSON'
  return (
    <div className="space-y-1">
      <p className="flex items-start gap-2 type-small-strong text-ink">
        <span className="mt-1.5 flex">
          <SourceDot tone={tone} />
        </span>
        <span className="break-words">
          {lead}
          {session.is_mock && origin !== 'practice' && (
            <span className="font-normal text-ink-2"> (marked is_mock: mock data)</span>
          )}
        </span>
      </p>
      <p className="type-mono break-words text-muted">
        Run {s.run_id} | model {s.model}
        {prompt && <> | prompt {prompt}</>} | scored {formatTimestamp(s.scored_at)}
      </p>
    </div>
  )
}

/** Band-styled download button. */
const bandButton = `inline-flex h-8 items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-3 type-small font-medium text-white transition hover:bg-white/15 ${focusRing}`

/**
 * The session header, inside the navy Band: breadcrumb, topic, one line of facts, downloads,
 * and (when the session is scored) the threshold measures as a strip of key numbers.
 */
export function SessionHeader({ entry }: { entry: RunEntry }) {
  const session = entry.session
  const state = session.scoreability.state
  const s = session.scorer
  const prompt = s.prompt_versions.volley_coder ?? Object.values(s.prompt_versions)[0]
  const facts: Array<{ key: string; node: ReactNode; wide?: boolean }> = [
    {
      key: 'channel',
      node: <>{channelLine(session)}</>,
    },
    {
      key: 'volleys',
      node: (
        <>
          <b className="font-medium text-white tabular-nums">{session.scoreability.agent_volleys}</b> coach volleys,{' '}
          <b className="font-medium text-white tabular-nums">{session.turns.length}</b> turns
        </>
      ),
    },
    {
      key: 'scoreability',
      node: (
        <span title={SCOREABILITY_COPY[state].explain}>
          Scoreability <b className="font-medium text-white">{SCOREABILITY_COPY[state].label}</b>
        </span>
      ),
    },
    {
      key: 'source',
      wide: true,
      node: isInventedSample(session) ? <>Invented sample, not real data</> : <>{sourceLabel(session)}</>,
    },
    {
      key: 'scored',
      wide: true,
      node: (
        <span title={`Run ${s.run_id}, model ${s.model}`}>
          Scored <b className="font-medium text-white tabular-nums">{formatTimestamp(s.scored_at)}</b>
          {prompt && (
            <>
              , prompt <span className="font-mono text-[12px]">{prompt}</span>
            </>
          )}
        </span>
      ),
    },
  ]
  return (
    <div className="pt-4 sm:pt-5">
      <nav aria-label="Breadcrumb" className="type-small text-on-dark-muted">
        <ol className="flex min-w-0 items-center gap-1.5">
          <li>
            <a href={hrefFor({ page: 'runs' })} className={`rounded-sm hover:text-white ${focusRing}`}>
              Runs
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="min-w-0 truncate font-mono text-[12px] text-on-dark-2">
            {session.session_id}
          </li>
        </ol>
      </nav>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] text-balance text-white sm:text-[27px] sm:leading-[1.15]">
            {sessionTopic(session)}
          </h1>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 type-small text-on-dark-2 sm:mt-2.5 sm:gap-x-7">
            {facts.map((f) => (
              <li key={f.key} className={f.wide ? 'max-sm:hidden' : undefined}>
                {f.node}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-2 max-sm:hidden">
          <button
            type="button"
            className={bandButton}
            onClick={() => downloadIssueLog(session.issues, session.scorer.run_id, 'csv', session.session_id)}
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            CSV
            <span className="sr-only"> of the issue log</span>
          </button>
          <button
            type="button"
            className={bandButton}
            onClick={() => downloadIssueLog(session.issues, session.scorer.run_id, 'jsonl', session.session_id)}
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            JSONL
            <span className="sr-only"> of the issue log</span>
          </button>
        </div>
      </div>
      {state !== 'not_scoreable' ? <MeasureStrip session={session} /> : <div className="h-5" />}
    </div>
  )
}

/** The threshold measures as key numbers on the band: value, glyph and word, threshold and basis. */
function MeasureStrip({ session }: { session: ScoredSession }) {
  const { compared } = splitMeasures(session)
  if (compared.length === 0) return null
  return (
    <ul
      aria-label="Measures against sponsor thresholds"
      className="mt-5 -mx-4 flex snap-x snap-mandatory scroll-px-4 overflow-x-auto border-t border-white/10 px-4 sm:scroll-px-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:overflow-visible lg:px-0 lg:grid-cols-[1.25fr_repeat(4,1fr)]"
    >
      {compared.map((m, i) => {
        const id = canonicalMeasureId(m.id)
        const shown = m.value !== null && (m.status === 'meets' || m.status === 'below')
        const value = shown ? formatMeasureValue(id, m.value) : 'n/a'
        const pct = value.endsWith('%')
        const neutral = session.is_mock
        const tone =
          m.status === 'below' && !neutral
            ? 'text-below-on-dark'
            : m.status === 'meets' && !neutral
              ? 'text-meets-on-dark'
              : 'text-on-dark-2'
        return (
          <li
            key={m.id}
            className={`w-[46%] min-w-[150px] shrink-0 snap-start py-3 pr-4 sm:w-[32%] lg:w-auto lg:min-w-0 lg:py-3.5 lg:pr-5 ${i < compared.length - 1 ? 'mr-4 border-r border-white/10 lg:mr-5' : ''}`}
          >
            <p className="truncate type-small font-medium text-on-dark-2">{measureLabel(m)}</p>
            <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-[24px] leading-none font-semibold tracking-[-0.025em] text-white tabular-nums lg:text-[30px]">
                {pct ? value.slice(0, -1) : value}
                {pct && <small className="ml-px text-[15px] font-medium tracking-normal text-on-dark-2">%</small>}
                {shown && measureUnit(id) === 'outOf5' && (
                  <small className="ml-px text-[15px] font-medium tracking-normal text-on-dark-2">/5</small>
                )}
              </span>
              <span className={`inline-flex items-center gap-1 type-caption font-semibold ${tone}`}>
                <Icon name={STATUS_STYLE[m.status].icon} className="h-3 w-3" />
                {STATUS_SHORT[m.status]}
                {neutral && (m.status === 'meets' || m.status === 'below') && ' (mock)'}
              </span>
            </p>
            <p className="mt-2 truncate type-caption text-on-dark-muted">
              {m.threshold ? capitalize(thresholdWords(id, m.threshold)) : 'No threshold'}, {basedOn(m)}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

const STATUS_SHORT: Record<ScoredSession['measures'][number]['status'], string> = {
  meets: 'Meets',
  below: 'Below',
  reported: 'Reported',
  insufficient_data: 'Not enough data',
  not_rated: 'Not rated',
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
