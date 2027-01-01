import type { PlannedMovement } from '../api/types'

/** 'yyyy-MM' del mes (1-12) de un año. */
export const monthOf = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`

/** Lo que te toca a ti (tu parte si es compartido), con signo: los ingresos en positivo y los gastos en negativo. */
export const signedAmount = (p: PlannedMovement) => (p.type === 'INCOME' ? p.ownedAmount : -p.ownedAmount)

/** Si el movimiento planificado cae en el mes 'yyyy-MM'. */
export function plannedInMonth(p: PlannedMovement, month: string): boolean {
  if (p.frequency === 'ONCE') return p.startMonth === month
  return p.startMonth <= month && (p.endMonth === null || month <= p.endMonth)
}

/**
 * Si todavia cuenta en la prevision en ese mes: los puntuales sin hacer del mes actual en adelante y los mensuales
 * desde el mes siguiente (lo del mes actual ya esta, o no, en el saldo de hoy). Igual que en la API.
 */
export function plannedPendingIn(p: PlannedMovement, month: string, thisMonth: string): boolean {
  if (!plannedInMonth(p, month)) return false
  return p.frequency === 'ONCE' ? !p.done && month >= thisMonth : month > thisMonth
}

/** Meses de un año en que cae (1 en los puntuales de ese año). */
export function monthsInYear(p: PlannedMovement, year: number): number {
  let months = 0
  for (let m = 1; m <= 12; m++) if (plannedInMonth(p, monthOf(year, m))) months++
  return months
}

/** Ingresos menos gastos planificados en cada mes de un año (12 importes, de enero a diciembre). */
export function netByMonth(items: PlannedMovement[], year: number): number[] {
  return Array.from({ length: 12 }, (_, i) => items.reduce((sum, p) => sum + (plannedInMonth(p, monthOf(year, i + 1)) ? signedAmount(p) : 0), 0))
}
