import { useState } from 'react'
import { formatMoney, today } from '../lib/format'
import type { Entry } from '../lib/recurringEntries'
import { EntryIcon } from './EntryIcon'

/** Dias con algo previsto que se ven antes de "Ver todo". */
const INITIAL_DAYS = 6

function daysBetween(from: string, to: string): number {
  return Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000)
}

/** "Hoy", "Mañana", "En 5 días". */
function relativeDay(days: number): string {
  if (days <= 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  return `En ${days} días`
}

/** "lun 5 ene". */
function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
}

/**
 * Linea de tiempo vertical de los cobros, pagos y traspasos previstos: un nodo por dia, con lo que pasa ese dia y lo
 * que llevas acumulado (pagos menos cobros) hasta cada dia.
 */
export function RecurringTimeline({ entries }: { entries: Entry[] }) {
  const [showAll, setShowAll] = useState(false)
  const now = today()

  const days: { date: string; items: Entry[] }[] = []
  for (const e of entries) {
    const last = days[days.length - 1]
    if (last?.date === e.date) last.items.push(e)
    else days.push({ date: e.date, items: [e] })
  }
  if (days.length === 0) return <p className="py-2 text-sm text-slate-500">Nada previsto.</p>

  // Acumulado hasta cada dia: lo que sale menos lo que entra (los traspasos no cambian lo que tienes)
  let running = 0
  const withTotals = days.map((d) => {
    const net = d.items.reduce((sum, e) => sum + (e.tone === 'income' ? e.amount : e.tone === 'expense' ? -e.amount : 0), 0)
    running += net
    return { ...d, net, running }
  })
  const shown = showAll ? withTotals : withTotals.slice(0, INITIAL_DAYS)

  return (
    <div>
      <ol className="relative">
        {/* Linea vertical que une los dias */}
        <span aria-hidden className="absolute top-3 bottom-3 left-[15px] w-px bg-gradient-to-b from-primary-400/60 via-white/10 to-white/5" />
        {shown.map((day) => {
          const inDays = daysBetween(now, day.date)
          const soon = inDays <= 2
          return (
            <li key={day.date}>
              <div className="relative pb-5 pl-10">
                {/* Nodo del dia: lleno y con halo si es inminente */}
                <span
                  aria-hidden
                  className={`absolute top-1 left-[9px] size-[13px] rounded-full ring-4 ring-[#0a0a0b] ${
                    soon ? 'bg-primary-400 shadow-[0_0_12px_rgba(107,140,255,0.8)]' : 'border-2 border-slate-500 bg-[#0a0a0b]'
                  }`}
                />
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm">
                    <span className={`font-semibold ${soon ? 'text-primary-200' : 'text-slate-200'}`}>{relativeDay(inDays)}</span>
                    <span className="ml-2 text-xs text-slate-500">{shortDate(day.date)}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Acumulado{' '}
                    <span className={day.running >= 0 ? 'text-income-text' : 'text-slate-300'}>
                      {day.running >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(day.running))}
                    </span>
                  </p>
                </div>
                <ul className="space-y-1.5">
                  {day.items.map((e) => (
                    <li key={e.key} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/[0.05]">
                      <EntryIcon entry={e} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-100">{e.title}</p>
                        <p className="truncate text-xs text-slate-500">{e.detail}</p>
                      </div>
                      <span
                        className={`text-sm font-semibold whitespace-nowrap tabular-nums ${
                          e.tone === 'income' ? 'text-income-text' : e.tone === 'expense' ? 'text-slate-100' : 'text-slate-300'
                        }`}
                      >
                        {e.tone === 'income' ? '+' : e.tone === 'expense' ? '−' : ''}
                        {formatMoney(e.amount, e.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          )
        })}
      </ol>
      {withTotals.length > INITIAL_DAYS && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="ml-10 text-xs font-medium text-primary-300 hover:text-primary-200">
          {showAll ? 'Ver menos' : `Ver los ${withTotals.length} días`}
        </button>
      )}
    </div>
  )
}
