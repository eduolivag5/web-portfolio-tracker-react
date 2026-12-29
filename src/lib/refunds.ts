import type { Transaction } from '../api/types'

/**
 * Si es una devolucion (un Bizum que devuelve un gasto). Las devoluciones no son movimientos por si mismas: van
 * dentro de su gasto, sean del mes que sean.
 */
export function isRefund(t: Transaction): boolean {
  return t.reimbursedTransactionId != null
}

/** Devoluciones de `pool` agrupadas por el gasto que devuelven. */
export function refundsByExpense(pool: Transaction[]): Map<number, Transaction[]> {
  const byExpense = new Map<number, Transaction[]>()
  for (const t of pool) {
    if (t.reimbursedTransactionId == null) continue
    const list = byExpense.get(t.reimbursedTransactionId) ?? []
    list.push(t)
    byExpense.set(t.reimbursedTransactionId, list)
  }
  return byExpense
}
