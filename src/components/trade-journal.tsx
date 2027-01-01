'use client'

import { useEffect, useState } from 'react'
import { timeframeMs, timeframeShort } from '@/features/market/timeframes'
import type { TrackerSignal } from '@/features/signals/tracker'
import { formatQuote, formatTradeDirection, formatUtc } from '@/lib/format'

type JournalRecord = {
  signalId: string
  taken: boolean
  won: boolean
  followedRules: boolean
  feedback: string
  updatedAt: number
}

type JournalDraft = {
  taken: boolean
  won: boolean
  followedRules: boolean
  feedback: string
}

const STORAGE_KEY = 'bellwether:trade-journal:v1'

function loadRecords(): Record<string, JournalRecord> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return {}
    return parsed as Record<string, JournalRecord>
  } catch {
    return {}
  }
}

function outcomeLabel(record: JournalRecord): string {
  if (!record.taken) return 'Skipped'
  const outcome = record.won ? 'Won (ITM)' : 'Loss (OTM)'
  return `${outcome} • ${record.followedRules ? 'Rules followed' : 'Rules deviated'}`
}

function RadioGroup({
  legend,
  name,
  value,
  onChange,
  options,
}: {
  legend: string
  name: string
  value: boolean
  onChange: (value: boolean) => void
  options: [string, string]
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm leading-[1.4] font-medium text-ink">{legend}</legend>
      <div className="mt-1.5 flex flex-wrap gap-4">
        {[false, true].map((option, index) => (
          <label key={String(option)} className="flex items-center gap-1.5 text-sm text-ink">
            <input
              type="radio"
              name={name}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {options[index]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function TradeJournal({ signals }: { signals: TrackerSignal[] }) {
  const [records, setRecords] = useState<Record<string, JournalRecord>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<JournalDraft>({
    taken: true,
    won: true,
    followedRules: true,
    feedback: '',
  })

  useEffect(() => {
    const timer = setTimeout(() => setRecords(loadRecords()), 0)
    return () => clearTimeout(timer)
  }, [])

  const startEditing = (signal: TrackerSignal) => {
    const existing = records[signal.id]
    setDraft({
      taken: existing?.taken ?? true,
      won: existing?.won ?? true,
      followedRules: existing?.followedRules ?? true,
      feedback: existing?.feedback ?? '',
    })
    setEditingId(signal.id)
  }

  const saveRecord = (signalId: string) => {
    const record: JournalRecord = {
      signalId,
      taken: draft.taken,
      won: draft.won,
      followedRules: draft.followedRules,
      feedback: draft.feedback.trim(),
      updatedAt: Date.now(),
    }
    setRecords((previous) => {
      const next = { ...previous, [signalId]: record }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // The journal still shows this session if storage is unavailable.
      }
      return next
    })
    setEditingId(null)
  }

  return (
    <section
      aria-labelledby="journal-heading"
      className="min-w-0 rounded-[4px] border border-line bg-surface p-5"
    >
      <h3
        id="journal-heading"
        className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
      >
        Trade Performance Journal &amp; Discipline Audit
      </h3>
      <p className="mt-1 text-sm leading-[1.45] text-muted">
        Record what you did after each signal. Entries stay in this browser only.
      </p>

      {signals.length === 0 ? (
        <p className="mt-4 text-sm leading-[1.5] text-muted">
          No signals to journal yet. Records appear here as signals print.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Trade journal"
          tabIndex={0}
          className="mt-4 overflow-x-auto rounded-[4px] border-t border-line"
        >
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <caption className="sr-only">Trade journal</caption>
            <thead>
              <tr className="border-b border-line">
                {[
                  'Closed',
                  'Pair / Direction',
                  'Timeframe & Strategy',
                  'Entry Price',
                  'Outcome / Rules',
                  'Trader Feedback',
                  'Action',
                ].map((header) => (
                  <th
                    key={header}
                    scope="col"
                    className="px-3 py-2.5 text-sm leading-[1.4] font-medium text-muted"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {signals.map((signal) => {
                const record = records[signal.id]
                const closedAt = new Date(signal.barOpenTime + timeframeMs(signal.timeframe))
                const direction = formatTradeDirection(signal.direction)
                return (
                  <tr key={signal.id} className="border-b border-line last:border-b-0">
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted tabular-nums">
                      {formatUtc(closedAt, 'time')}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-semibold text-ink">
                      {signal.instrument}{' '}
                      <span className={signal.direction === 'long' ? 'text-long' : 'text-short'}>
                        {direction}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted">
                      [{timeframeShort(signal.timeframe)}] {signal.strategyLabel}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {formatQuote(signal.entryPrice)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {record ? outcomeLabel(record) : 'Unrecorded'}
                    </td>
                    <td className="max-w-[220px] px-3 py-2.5 text-muted">
                      {record?.feedback ? record.feedback : '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEditing(signal)}
                        className="min-h-9 font-semibold text-cobalt underline underline-offset-4 hover:text-ink"
                      >
                        {record ? 'Edit' : 'Record'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {editingId ? (
        <form
          className="mt-4 space-y-4 rounded-[4px] border border-line bg-paper p-4"
          onSubmit={(event) => {
            event.preventDefault()
            saveRecord(editingId)
          }}
        >
          <h4 className="font-display text-lg leading-[1.25] font-semibold">
            Record trade result
          </h4>
          <RadioGroup
            legend="1. Did you take a trade on this signal?"
            name="journal-taken"
            value={draft.taken}
            onChange={(taken) => setDraft((previous) => ({ ...previous, taken }))}
            options={['No (Skipped)', 'Yes (Executed)']}
          />
          <RadioGroup
            legend="2. Did the trade win (ITM)?"
            name="journal-won"
            value={draft.won}
            onChange={(won) => setDraft((previous) => ({ ...previous, won }))}
            options={['No (Loss / OTM)', 'Yes (Won / ITM)']}
          />
          <RadioGroup
            legend="3. Did you follow the signal parameters (15-minute duration, fresh crossover, no early close)?"
            name="journal-rules"
            value={draft.followedRules}
            onChange={(followedRules) =>
              setDraft((previous) => ({ ...previous, followedRules }))
            }
            options={['No (Deviated)', 'Yes (Followed 100%)']}
          />
          <div>
            <label
              htmlFor="journal-feedback"
              className="text-sm leading-[1.4] font-medium text-ink"
            >
              Honest trader feedback
            </label>
            <textarea
              id="journal-feedback"
              rows={2}
              value={draft.feedback}
              onChange={(event) =>
                setDraft((previous) => ({ ...previous, feedback: event.target.value }))
              }
              className="mt-1.5 w-full rounded-[2px] border border-line bg-surface px-3 py-2 text-sm text-ink"
              placeholder="Why did you take, skip, or deviate from this signal?"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="min-h-11 rounded-[2px] bg-ink px-4 text-sm font-semibold text-surface"
            >
              Save Journal Record
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="min-h-11 rounded-[2px] border border-line px-4 text-sm font-semibold text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
