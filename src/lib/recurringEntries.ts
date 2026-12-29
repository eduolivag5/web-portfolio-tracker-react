import type { Category, RecurringTransaction, UpcomingTransaction, UpcomingTransfer } from '../api/types'
import { merchantLogo, type MerchantLogo } from './merchants'

/** Cobro, pago o traspaso recurrente previsto en una fecha, con lo necesario para dibujarlo. */
export interface Entry {
  key: string
  date: string
  title: string
  amount: number
  currency: string
  tone: 'income' | 'expense' | 'transfer'
  logo?: MerchantLogo
  category?: Category
  /** Categoria y cuenta, o las dos cuentas de un traspaso. */
  detail: string
}

/** Une las previsiones de recurrentes y traspasos, por fecha. */
export function buildEntries(
  transactions: UpcomingTransaction[],
  transfers: UpcomingTransfer[],
  recurring: RecurringTransaction[],
  categories: Category[],
): Entry[] {
  const byId = new Map(recurring.map((r) => [r.id, r]))
  return [
    ...transactions.map((u) => {
      const r = byId.get(u.recurringTransactionId)
      return {
        key: `r-${u.recurringTransactionId}-${u.date}`,
        date: u.date,
        title: u.description,
        amount: u.amount,
        currency: u.currency,
        tone: u.type === 'INCOME' ? ('income' as const) : ('expense' as const),
        logo: merchantLogo(u.description),
        category: categories.find((c) => c.id === r?.categoryId),
        detail: [r?.categoryName, r?.accountName].filter(Boolean).join(' · ') || (u.type === 'INCOME' ? 'Ingreso' : 'Gasto'),
      }
    }),
    ...transfers.map((u) => ({
      key: `t-${u.recurringTransferId}-${u.date}`,
      date: u.date,
      title: u.description || 'Traspaso',
      amount: u.amount,
      currency: u.currency,
      tone: 'transfer' as const,
      detail: `${u.fromAccountName} → ${u.toAccountName}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}
