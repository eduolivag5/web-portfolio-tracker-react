import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { recurringApi, recurringTransfersApi } from '../api/endpoints'
import type { Category, RecurringTransaction } from '../api/types'
import { useApi } from '../hooks/useApi'
import { currentMonth, formatDayHeading, formatMoney, formatMonth, monthRange, shiftMonth, today } from '../lib/format'
import { buildEntries, type Entry } from '../lib/recurringEntries'
import { EntryIcon } from './EntryIcon'

/** Meses hacia delante que se pueden ver (la API da previsiones de hasta 366 dias). */
const MAX_MONTHS_AHEAD = 11

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/**
 * Calendario de un mes con los cobros, pagos y traspasos recurrentes previstos: un icono por cada uno en su dia.
 * Al lado (en pantallas grandes; debajo en el movil) va un panel: el detalle del dia tocado o, si no hay ninguno, `aside`.
 */
export function RecurringCalendar({
  recurring,
  categories,
  aside,
  asideTitle,
}: {
  recurring: RecurringTransaction[]
  categories: Category[]
  aside?: ReactNode
  asideTitle?: string
}) {
  const thisMonth = currentMonth()
  const [month, setMonth] = useState(thisMonth)
  const [selected, setSelected] = useState<string | null>(null)
  const now = today()

  // Previsiones desde hoy hasta el final del mes que se ve
  const { to } = monthRange(month)
  const days = Math.min(366, Math.max(1, Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${now}T12:00:00`).getTime()) / 86_400_000)))
  const upcoming = useApi(['recurring', 'calendar', days], async () => ({
    transactions: await recurringApi.upcoming(days),
    transfers: await recurringTransfersApi.upcoming(days),
  }))

  const entries = buildEntries(upcoming.data?.transactions ?? [], upcoming.data?.transfers ?? [], recurring, categories).filter((e) => e.date.startsWith(month))

  const byDay = new Map<string, Entry[]>()
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])

  // Celdas: huecos hasta el lunes de la primera semana y luego cada dia del mes
  const [y, m] = month.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const leading = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const cells: (string | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ]

  const expenseTotal = entries.filter((e) => e.tone === 'expense').reduce((sum, e) => sum + e.amount, 0)
  const incomeTotal = entries.filter((e) => e.tone === 'income').reduce((sum, e) => sum + e.amount, 0)
  const selectedEntries = selected ? (byDay.get(selected) ?? []) : []
  const monthsAhead = (Number(month.slice(0, 4)) - Number(thisMonth.slice(0, 4))) * 12 + Number(month.slice(5)) - Number(thisMonth.slice(5))

  function changeMonth(delta: number) {
    setMonth(shiftMonth(month, delta))
    setSelected(null)
  }

  return (
    <div className="lg:grid lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      <div className="max-w-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
          <button
            type="button"
            disabled={month === thisMonth}
            className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
            onClick={() => changeMonth(-1)}
            aria-label="Mes anterior"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="w-36 text-center text-sm font-semibold text-white">{formatMonth(month)}</span>
          <button
            type="button"
            disabled={monthsAhead >= MAX_MONTHS_AHEAD}
            className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
            onClick={() => changeMonth(1)}
            aria-label="Mes siguiente"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          {month === thisMonth ? 'Lo que queda: ' : ''}
          <span className="text-slate-300">−{formatMoney(expenseTotal)}</span>
          {incomeTotal > 0 && (
            <>
              {' · '}
              <span className="text-income-text">+{formatMoney(incomeTotal)}</span>
            </>
          )}
        </p>
      </div>

      {/* Compacto: en pantallas grandes no pasa de un ancho de tarjeta */}
      <div className={`transition-opacity ${upcoming.loading ? 'opacity-50' : ''}`}>
        <div className="mb-1 grid grid-cols-7 gap-0.5">
          {WEEKDAYS.map((d) => (
            <span key={d} className="text-center text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((date, i) => {
            if (!date) return <span key={`empty-${i}`} />
            const dayEntries = byDay.get(date) ?? []
            const past = date < now
            const isToday = date === now
            const isSelected = date === selected
            // Uno grande; dos medianos; con mas, uno y "+N" (en el movil no caben mas en la casilla)
            const shown = dayEntries.slice(0, dayEntries.length > 2 ? 1 : 2)
            const extra = dayEntries.length - shown.length
            return (
              <button
                key={date}
                type="button"
                disabled={dayEntries.length === 0}
                onClick={() => setSelected(isSelected ? null : date)}
                aria-label={`${Number(date.slice(8))}${dayEntries.length ? `: ${dayEntries.map((e) => e.title).join(', ')}` : ''}`}
                className={`flex h-14 flex-col items-center justify-center gap-1 rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-primary-400/12 ring-1 ring-primary-400/50'
                    : dayEntries.length > 0
                      ? 'bg-white/[0.035] ring-1 ring-white/[0.06] hover:bg-white/[0.06]'
                      : 'ring-1 ring-white/[0.03]'
                } ${past ? 'opacity-35' : ''}`}
              >
                <span
                  className={`leading-none tabular-nums ${
                    // Con pagos, el numero se achica para dejar sitio a los logos
                    isToday
                      ? dayEntries.length
                        ? 'grid size-3.5 place-items-center rounded-full bg-primary-400 text-[8px] font-bold text-slate-950'
                        : 'grid size-4 place-items-center rounded-full bg-primary-400 text-[10px] font-bold text-slate-950'
                      : dayEntries.length
                        ? 'text-[9px] font-semibold text-slate-400'
                        : 'text-[11px] text-slate-500'
                  }`}
                >
                  {Number(date.slice(8))}
                </span>
                {dayEntries.length > 0 && (
                  <span className="flex items-center gap-0.5">
                    {shown.map((e) => (
                      <EntryIcon key={e.key} entry={e} className={dayEntries.length === 1 ? 'size-7' : dayEntries.length === 2 ? 'size-5' : 'size-6'} small />
                    ))}
                    {extra > 0 && <span className="text-[10px] leading-none font-semibold text-slate-400">+{extra}</span>}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      </div>

      <div className="mt-6 min-w-0 lg:mt-0">
      {selected ? (
        <div key={selected} className="animate-fade-in">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">{formatDayHeading(selected)}</h3>
            <button
              type="button"
              className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/5 hover:text-white"
              onClick={() => setSelected(null)}
            >
              <X className="size-3.5" />
              Cerrar
            </button>
          </div>
        <ul className="rounded-2xl px-3 py-1 ring-1 ring-white/[0.07]">
          {selectedEntries.map((e) => (
            <li key={e.key} className="flex items-center gap-3 border-b border-white/[0.05] py-2.5 last:border-0">
              <EntryIcon entry={e} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-100">{e.title}</p>
                <p className="truncate text-xs text-slate-500">{e.detail}</p>
              </div>
              <span
                className={`text-sm font-semibold whitespace-nowrap tabular-nums ${e.tone === 'income' ? 'text-income-text' : e.tone === 'expense' ? 'text-slate-100' : 'text-slate-300'}`}
              >
                {e.tone === 'income' ? '+' : e.tone === 'expense' ? '−' : ''}
                {formatMoney(e.amount, e.currency)}
              </span>
            </li>
          ))}
        </ul>
        </div>
      ) : (
        aside && (
          <>
            {asideTitle && <h3 className="mb-3 text-sm font-semibold text-white">{asideTitle}</h3>}
            {aside}
          </>
        )
      )}
      </div>
    </div>
  )
}
