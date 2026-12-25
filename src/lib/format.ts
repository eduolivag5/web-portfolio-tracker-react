import type { AccountType, PaymentMethod, TransactionType } from '../api/types'

export function formatMoney(amount: number | null | undefined, currency = 'EUR'): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency, useGrouping: 'always' }).format(amount ?? 0)
}

/** 'yyyy-MM-dd' -> '25 dic 2026' (sin pasar por UTC para no cambiar de dia). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Fecha local en formato 'yyyy-MM-dd'. */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function today(): string {
  return toIsoDate(new Date())
}

/** 'yyyy-MM' del mes actual. */
export function currentMonth(): string {
  return today().slice(0, 7)
}

/** Primer y ultimo dia de un mes 'yyyy-MM'. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  return { from: toIsoDate(new Date(y, m - 1, 1)), to: toIsoDate(new Date(y, m, 0)) }
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  return toIsoDate(new Date(y, m - 1 + delta, 1)).slice(0, 7)
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export const transactionTypeLabels: Record<TransactionType, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Gasto',
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  CARD: 'Tarjeta',
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  BIZUM: 'Bizum',
  DIRECT_DEBIT: 'Domiciliación',
  OTHER: 'Otro',
}

export const accountTypeLabels: Record<AccountType, string> = {
  CHECKING: 'Cuenta corriente',
  SAVINGS: 'Ahorro',
  REMUNERATED: 'Remunerada',
  DEPOSIT: 'Depósito',
  INVESTMENT: 'Inversión',
  BROKER: 'Broker',
  PENSION: 'Plan de pensiones',
  CASH: 'Efectivo',
  LOAN: 'Préstamo',
  MORTGAGE: 'Hipoteca',
  CREDIT_CARD: 'Tarjeta de crédito',
  OTHER: 'Otra',
}

/**
 * Tipos de cuenta que se pueden crear desde el formulario basico.
 * El resto (remuneradas, depositos, prestamos, hipotecas) necesitan intereses o vencimientos:
 * se añadiran cuando el formulario tenga esos campos.
 */
export const basicAccountTypes: AccountType[] = ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD', 'INVESTMENT', 'BROKER', 'PENSION', 'OTHER']

/** Importe abreviado para ejes: 1.200 -> '1,2 mil'. */
export function formatCompact(amount: number): string {
  return new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 }).format(amount)
}

/** Cabecera de un dia en listas: 'Hoy', 'Ayer' o 'lunes, 21 de diciembre'. */
export function formatDayHeading(iso: string): string {
  if (iso === today()) return 'Hoy'
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (iso === toIsoDate(yesterday)) return 'Ayer'
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const sameYear = y === new Date().getFullYear()
  const label = date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Nombre corto del mes de 'yyyy-MM': 'dic'. */
export function formatMonthShort(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
}
