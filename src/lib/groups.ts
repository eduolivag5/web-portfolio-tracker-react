import type { Transaction, TransactionGroup } from '../api/types'
import { formatDate } from './format'

/** Lo que suman unos movimientos: ingresos menos gastos (los gastos con devoluciones, lo que costaron de verdad). */
export function selectionTotal(transactions: Iterable<Transaction>): number {
  let total = 0
  for (const t of transactions) total += t.type === 'INCOME' ? t.netAmount : -t.netAmount
  return total
}

/** Fechas de un grupo: "3 may – 9 may 2026", o un solo dia. */
export function groupDates(g: Pick<TransactionGroup, 'firstDate' | 'lastDate'>): string {
  if (!g.firstDate || !g.lastDate) return 'Sin movimientos'
  if (g.firstDate === g.lastDate) return formatDate(g.firstDate)
  const sameYear = g.firstDate.slice(0, 4) === g.lastDate.slice(0, 4)
  return `${sameYear ? formatDate(g.firstDate).replace(/ \d{4}$/, '') : formatDate(g.firstDate)} – ${formatDate(g.lastDate)}`
}
