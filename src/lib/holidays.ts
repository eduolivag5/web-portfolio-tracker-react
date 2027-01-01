// Calendario laboral de Albacete (capital): festivos nacionales (BOE), de Castilla-La Mancha (DOCM) y locales (BOP).

export type HolidayScope = 'national' | 'regional' | 'local'

export interface Holiday {
  /** Fecha ISO (AAAA-MM-DD). */
  date: string
  name: string
  scope: HolidayScope
}

export const HOLIDAY_PLACE = 'Albacete'

export const holidayScopeLabels: Record<HolidayScope, string> = {
  national: 'Nacional',
  regional: 'Castilla-La Mancha',
  local: 'Local',
}

/**
 * 2027: BOE-A-2026-21254 (nacionales), Decreto 34/2026 de Castilla-La Mancha (regionales: Jueves Santo, Corpus en lugar de
 * San José y el Día de la Región el lunes 31 de mayo en lugar del 15 de agosto, que cae en domingo) y fiestas locales de
 * Albacete (San Juan y Virgen de los Llanos). El 1 de mayo y el 25 de diciembre caen en sábado.
 */
const HOLIDAYS: Record<number, Holiday[]> = {
  2027: [
    { date: '2027-01-01', name: 'Año Nuevo', scope: 'national' },
    { date: '2027-01-06', name: 'Epifanía del Señor', scope: 'national' },
    { date: '2027-03-25', name: 'Jueves Santo', scope: 'regional' },
    { date: '2027-03-26', name: 'Viernes Santo', scope: 'national' },
    { date: '2027-05-01', name: 'Fiesta del Trabajo', scope: 'national' },
    { date: '2027-05-27', name: 'Corpus Christi', scope: 'regional' },
    { date: '2027-05-31', name: 'Día de Castilla-La Mancha', scope: 'regional' },
    { date: '2027-06-24', name: 'San Juan', scope: 'local' },
    { date: '2027-09-08', name: 'Virgen de los Llanos', scope: 'local' },
    { date: '2027-10-12', name: 'Fiesta Nacional de España', scope: 'national' },
    { date: '2027-11-01', name: 'Todos los Santos', scope: 'national' },
    { date: '2027-12-06', name: 'Día de la Constitución', scope: 'national' },
    { date: '2027-12-08', name: 'Inmaculada Concepción', scope: 'national' },
    { date: '2027-12-25', name: 'Navidad', scope: 'national' },
  ],
}

/** Festivos de un año, o null si aun no se tiene su calendario. */
export function holidaysOf(year: number): Holiday[] | null {
  return HOLIDAYS[year] ?? null
}

/** Fecha ISO de un dia. */
export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function isWeekend(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  const day = new Date(y, m - 1, d).getDay()
  return day === 0 || day === 6
}

function shift(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  return isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

export interface VacationRange {
  /** Primer y ultimo dia de vacaciones del tramo. */
  from: string
  to: string
  /** Dias de vacaciones que gasta. */
  days: number
  /** Dias libres seguidos, contando los fines de semana y festivos de alrededor. */
  freeFrom: string
  freeTo: string
  freeDays: number
}

/**
 * Tramos de vacaciones: dias elegidos que quedan seguidos si se cuentan los fines de semana y festivos de entre medias.
 * Cada tramo dice cuantos dias libres seguidos da, con los no laborables de antes y de despues.
 */
export function vacationRanges(days: string[], holidays: Set<string>): VacationRange[] {
  const off = (iso: string) => isWeekend(iso) || holidays.has(iso)
  const chosen = new Set(days)
  const sorted = [...chosen].sort()
  const ranges: VacationRange[] = []
  for (const day of sorted) {
    const last = ranges[ranges.length - 1]
    if (last) {
      // Sigue el tramo si entre su ultimo dia y este solo hay dias no laborables
      let d = shift(last.to, 1)
      while (d < day && off(d)) d = shift(d, 1)
      if (d === day) {
        last.to = day
        last.days++
        continue
      }
    }
    ranges.push({ from: day, to: day, days: 1, freeFrom: day, freeTo: day, freeDays: 0 })
  }
  for (const r of ranges) {
    let start = r.from
    while (off(shift(start, -1)) || chosen.has(shift(start, -1))) start = shift(start, -1)
    let end = r.to
    while (off(shift(end, 1)) || chosen.has(shift(end, 1))) end = shift(end, 1)
    r.freeFrom = start
    r.freeTo = end
    r.freeDays = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1
  }
  return ranges
}
