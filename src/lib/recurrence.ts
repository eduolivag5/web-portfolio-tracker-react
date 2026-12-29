import type { Frequency } from '../api/types'
import { toIsoDate } from './format'

/**
 * Si una categoria es la de suscripciones ("Suscripciones", "Suscripción"...). Una suscripcion no es otra clase de
 * recurrente: es un gasto recurrente con esa categoria.
 */
export function isSubscriptionCategory(name: string | null | undefined): boolean {
  return !!name && /^suscrip/.test(name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
}

/** Periodicidades, de la mas frecuente a la que menos. */
export const frequencies: Frequency[] = ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'BIMONTHLY', 'QUARTERLY', 'FOUR_MONTHLY', 'SEMIANNUAL', 'ANNUAL']

/** Las habituales, como atajos. */
export const commonFrequencies: Frequency[] = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL']

/** "cada mes", "cada dos semanas"... para frases como "Se repite cada mes". */
export const frequencyEvery: Record<Frequency, string> = {
  DAILY: 'cada día',
  WEEKLY: 'cada semana',
  BIWEEKLY: 'cada dos semanas',
  MONTHLY: 'cada mes',
  BIMONTHLY: 'cada dos meses',
  QUARTERLY: 'cada tres meses',
  FOUR_MONTHLY: 'cada cuatro meses',
  SEMIANNUAL: 'cada seis meses',
  ANNUAL: 'cada año',
}

const step: Record<Frequency, { days?: number; months?: number }> = {
  DAILY: { days: 1 },
  WEEKLY: { days: 7 },
  BIWEEKLY: { days: 14 },
  MONTHLY: { months: 1 },
  BIMONTHLY: { months: 2 },
  QUARTERLY: { months: 3 },
  FOUR_MONTHLY: { months: 4 },
  SEMIANNUAL: { months: 6 },
  ANNUAL: { months: 12 },
}

/**
 * Repeticion numero `n` de una serie que empieza en `start` (la 0 es el propio inicio). Como la API, si el dia no
 * existe en un mes (29, 30 o 31) se usa el ultimo dia de ese mes.
 */
export function occurrence(start: string, frequency: Frequency, n: number): string {
  const [y, m, d] = start.split('-').map(Number)
  const { days = 0, months = 0 } = step[frequency]
  if (days) return toIsoDate(new Date(y, m - 1, d + days * n))
  const lastDay = new Date(y, m - 1 + months * n + 1, 0).getDate()
  return toIsoDate(new Date(y, m - 1 + months * n, Math.min(d, lastDay)))
}
