import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { vacationsApi } from '../../api/endpoints'
import { queries } from '../../api/queries'
import { useApi } from '../../hooks/useApi'
import { HOLIDAY_PLACE, holidayScopeLabels, holidaysOf, isoDate, isWeekend, vacationRanges, type Holiday, type HolidayScope } from '../../lib/holidays'
import { today } from '../../lib/format'
import { ErrorMessage, Skeleton } from '../ui'

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

const legendLabels: Record<HolidayScope, string> = { national: 'Festivo nacional', regional: 'Festivo regional', local: 'Festivo local' }

/** Color de cada tipo de festivo (fondo suave y texto) y de los dias de vacaciones. */
const scopeStyles: Record<HolidayScope, { cell: string; dot: string }> = {
  national: { cell: 'bg-rose-500/15 text-rose-200', dot: 'bg-rose-400' },
  regional: { cell: 'bg-amber-500/15 text-amber-200', dot: 'bg-amber-400' },
  local: { cell: 'bg-violet-500/15 text-violet-200', dot: 'bg-violet-400' },
}

/**
 * Calendario laboral del año con los festivos de Albacete: se tocan los dias laborables para cogerlos de vacaciones.
 * Cada cambio se guarda al momento (en orden: siempre llega el ultimo estado); si falla, se vuelve a lo guardado.
 */
export default function VacationCalendar({ year }: { year: number }) {
  const queryClient = useQueryClient()
  const plan = useApi(...queries.vacations(year))
  const [days, setDays] = useState<Set<string> | null>(null)
  const [error, setError] = useState<unknown>()
  const [notice, setNotice] = useState<string | null>(null)
  const saving = useRef(Promise.resolve())
  const pending = useRef(0)

  // Lo guardado manda mientras no haya cambios en camino (al cambiar de año o si se cambia desde otro dispositivo)
  useEffect(() => {
    if (plan.data && pending.current === 0) setDays(new Set(plan.data.days))
  }, [plan.data])

  const holidays = holidaysOf(year)
  const byDate = new Map((holidays ?? []).map((h) => [h.date, h]))
  const holidaySet = new Set(byDate.keys())
  const allowance = plan.data?.allowance ?? 24
  const chosen = days ?? new Set<string>()
  const left = allowance - chosen.size
  const todayIso = today()

  function toggle(iso: string) {
    if (!days || !plan.data) return
    const next = new Set(days)
    if (next.has(iso)) {
      next.delete(iso)
    } else {
      if (next.size >= allowance) {
        setNotice(`Ya has elegido tus ${allowance} días. Quita alguno para coger otro.`)
        return
      }
      next.add(iso)
    }
    setNotice(null)
    setError(undefined)
    setDays(next)
    const body = { allowance, days: [...next].sort() }
    pending.current++
    saving.current = saving.current
      .then(() => vacationsApi.save(year, body))
      .then(
        (saved) => {
          pending.current--
          queryClient.setQueryData(['vacations', year], saved)
        },
        (err) => {
          pending.current--
          setError(err)
          // Se vuelve a lo ultimo guardado
          void queryClient.invalidateQueries({ queryKey: ['vacations', year] })
          const stored = queryClient.getQueryData<{ days: string[] }>(['vacations', year])
          if (stored) setDays(new Set(stored.days))
        },
      )
  }

  if (plan.error) return <ErrorMessage error={plan.error} />
  if (!plan.data || !days) return <Skeleton className="h-96 rounded-3xl" />

  const ranges = vacationRanges([...chosen], holidaySet)
  const workingHolidays = (holidays ?? []).filter((h) => !isWeekend(h.date)).length

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <p className="text-sm text-slate-400">Te quedan</p>
          <p className="mt-1 text-4xl font-semibold tracking-tighter text-white tabular-nums">
            {left} <span className="text-lg font-medium tracking-tight text-slate-400">de {allowance} días</span>
          </p>
        </div>
        <p className="text-sm text-slate-400 tabular-nums">
          {chosen.size} {chosen.size === 1 ? 'día elegido' : 'días elegidos'}
          {holidays && ` · ${workingHolidays} festivos entre semana en ${HOLIDAY_PLACE}`}
        </p>
      </div>
      <div className="mt-3 h-1.5 max-w-md overflow-hidden rounded-full bg-white/[0.07]">
        <div className="h-full rounded-full bg-primary-400 transition-[width] duration-300" style={{ width: `${allowance ? (chosen.size / allowance) * 100 : 0}%` }} />
      </div>

      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
        <LegendDot className="bg-primary-400" label="Vacaciones" />
        {(Object.keys(scopeStyles) as HolidayScope[]).map((s) => (
          <LegendDot key={s} className={scopeStyles[s].dot} label={legendLabels[s]} />
        ))}
        <LegendDot className="bg-slate-600" label="Fin de semana" />
      </div>

      {!holidays && (
        <p className="mt-4 max-w-prose text-sm text-slate-400">
          Aún no tengo el calendario laboral de {year} para {HOLIDAY_PLACE}: solo se marcan los fines de semana.
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm text-amber-200">
          {notice}
        </p>
      )}
      {error != null && (
        <div className="mt-4">
          <ErrorMessage error={error} />
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => (
          <Month key={i} year={year} month={i + 1} chosen={chosen} byDate={byDate} todayIso={todayIso} onToggle={toggle} />
        ))}
      </div>

      {ranges.length > 0 && (
        <div className="mt-10">
          <h3 className="text-sm font-semibold text-white">Tus vacaciones</h3>
          <ul className="mt-3 divide-y divide-white/[0.05]">
            {ranges.map((r) => (
              <li key={r.from} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                <span className="text-slate-200">{rangeLabel(r.from, r.to)}</span>
                <span className="text-slate-400 tabular-nums">
                  {r.days} {r.days === 1 ? 'día' : 'días'}
                  {r.freeDays > r.days && ` · ${r.freeDays} libres seguidos (${rangeLabel(r.freeFrom, r.freeTo)})`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {holidays && (
        <div className="mt-10">
          <h3 className="text-sm font-semibold text-white">Festivos de {year} en {HOLIDAY_PLACE}</h3>
          <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {holidays.map((h) => (
              <li key={h.date} className="flex items-center gap-3 py-1.5 text-sm">
                <span className={`size-2 shrink-0 rounded-full ${scopeStyles[h.scope].dot}`} aria-hidden />
                <span className="w-28 shrink-0 text-slate-400 tabular-nums">{dayLabel(h.date)}</span>
                <span className="min-w-0 truncate text-slate-200">{h.name}</span>
                {isWeekend(h.date) && <span className="text-xs text-slate-500">en fin de semana</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function Month({
  year,
  month,
  chosen,
  byDate,
  todayIso,
  onToggle,
}: {
  year: number
  month: number
  chosen: Set<string>
  byDate: Map<string, Holiday>
  todayIso: string
  onToggle: (iso: string) => void
}) {
  const first = new Date(year, month - 1, 1)
  const length = new Date(year, month, 0).getDate()
  const offset = (first.getDay() + 6) % 7 // Lunes primero
  const name = first.toLocaleDateString('es-ES', { month: 'long' })
  const inMonth = [...chosen].filter((d) => d.startsWith(isoDate(year, month, 1).slice(0, 8))).length
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-white capitalize">{name}</h3>
        {inMonth > 0 && <span className="text-xs text-primary-300 tabular-nums">{inMonth} {inMonth === 1 ? 'día' : 'días'}</span>}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1 text-[11px] font-medium text-slate-500">
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const iso = isoDate(year, month, i + 1)
          const holiday = byDate.get(iso)
          const weekend = isWeekend(iso)
          const selected = chosen.has(iso)
          const isToday = iso === todayIso
          const base = 'grid aspect-square place-items-center rounded-lg text-xs tabular-nums'
          const ring = isToday ? ' ring-1 ring-white/60' : ''
          if (holiday || weekend) {
            return (
              <span
                key={iso}
                title={holiday ? `${holiday.name} (${holidayScopeLabels[holiday.scope]})` : undefined}
                className={`${base}${ring} ${holiday ? `${scopeStyles[holiday.scope].cell} font-semibold` : 'text-slate-600'}`}
              >
                {i + 1}
                {holiday && <span className="sr-only">, festivo: {holiday.name}</span>}
              </span>
            )
          }
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={selected}
              aria-label={`${dayLabel(iso)}${selected ? ', de vacaciones' : ''}`}
              onClick={() => onToggle(iso)}
              className={`${base}${ring} transition-[background-color,color,transform] active:scale-90 ${
                selected ? 'bg-primary-400 font-semibold text-slate-950' : 'text-slate-200 hover:bg-white/[0.07]'
              }`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`size-2.5 rounded-sm ${className}`} aria-hidden />
      {label}
    </span>
  )
}

/** "lun 2 ago". */
function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
}

/** "2 ago" o "2 – 13 ago" o "30 jul – 3 ago". */
function rangeLabel(from: string, to: string): string {
  const fmt = (iso: string, withMonth: boolean) => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString('es-ES', withMonth ? { day: 'numeric', month: 'short' } : { day: 'numeric' }).replace('.', '')
  }
  if (from === to) return fmt(from, true)
  return from.slice(0, 7) === to.slice(0, 7) ? `${fmt(from, false)} – ${fmt(to, true)}` : `${fmt(from, true)} – ${fmt(to, true)}`
}
