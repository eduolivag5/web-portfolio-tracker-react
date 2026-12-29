import type { Frequency } from '../api/types'
import { formatDate, frequencyLabels } from '../lib/format'
import { commonFrequencies, frequencies, frequencyEvery, occurrence } from '../lib/recurrence'
import { DatePicker } from './DatePicker'
import { Select } from './Select'
import { Field } from './ui'

export interface Recurrence {
  frequency: Frequency
  /** '' = sin fecha de fin. */
  endDate: string
}

/** Periodicidad (con atajos para las habituales) y fecha de fin opcional, con las proximas fechas como ayuda. */
export function RecurrenceFields({ value, onChange, startDate }: { value: Recurrence; onChange: (next: Recurrence) => void; startDate: string }) {
  const next = startDate ? [1, 2].map((n) => occurrence(startDate, value.frequency, n)) : []
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {commonFrequencies.map((f) => {
          const selected = value.frequency === f
          return (
            <button
              key={f}
              type="button"
              onClick={() => onChange({ ...value, frequency: f })}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selected ? 'bg-primary-400/12 text-primary-200 ring-1 ring-primary-400/50' : 'text-slate-400 ring-1 ring-white/[0.08] hover:text-slate-200'
              }`}
            >
              {frequencyLabels[f]}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Cada cuánto">
          <Select<Frequency>
            aria-label="Cada cuánto"
            value={value.frequency}
            onChange={(frequency) => onChange({ ...value, frequency })}
            options={frequencies.map((f) => ({ value: f, label: frequencyLabels[f] }))}
          />
        </Field>
        <Field label="Hasta · opcional">
          <DatePicker aria-label="Hasta" min={startDate || undefined} value={value.endDate} onChange={(endDate) => onChange({ ...value, endDate })} />
        </Field>
      </div>
      {next.length > 0 && (
        <p className="text-xs text-slate-500">
          Se repetirá {frequencyEvery[value.frequency]}: el {formatDate(next[0])}, el {formatDate(next[1])}…
          {value.endDate ? (
            <>
              {' '}hasta el {formatDate(value.endDate)}.{' '}
              <button type="button" onClick={() => onChange({ ...value, endDate: '' })} className="font-medium text-primary-300 hover:text-primary-200">
                Quitar fin
              </button>
            </>
          ) : (
            ' sin fecha de fin.'
          )}
        </p>
      )}
    </div>
  )
}
