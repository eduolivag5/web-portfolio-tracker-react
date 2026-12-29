import type { UpcomingTransaction, UpcomingTransfer } from '../api/types'

/** Repeticion de un recurrente que aun no se ha apuntado (se apuntara sola en su fecha). */
export interface Planned {
  key: string
  date: string
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER'
  description: string
  amount: number
  currency: string
  /** "Suscripción", "Corriente → Ahorro"... */
  detail: string
}

export function plannedFrom(transactions: UpcomingTransaction[], transfers: UpcomingTransfer[]): Planned[] {
  return [
    ...transactions.map((u) => ({
      key: `pr-${u.recurringTransactionId}-${u.date}`,
      date: u.date,
      kind: u.type,
      description: u.description,
      amount: u.amount,
      currency: u.currency,
      detail: u.subscription ? 'Suscripción' : u.type === 'INCOME' ? 'Ingreso recurrente' : 'Gasto recurrente',
    })),
    ...transfers.map((u) => ({
      key: `pt-${u.recurringTransferId}-${u.date}`,
      date: u.date,
      kind: 'TRANSFER' as const,
      description: u.description || 'Traspaso',
      amount: u.amount,
      currency: u.currency,
      detail: `${u.fromAccountName} → ${u.toAccountName}`,
    })),
  ]
}
