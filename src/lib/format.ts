import type { Account, AccountType, CryptoTransactionType, Frequency, PaymentMethod, TransactionType } from '../api/types'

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

/** Suma meses y/o dias a una fecha 'yyyy-MM-dd'. */
export function addToDate(iso: string, { months = 0, days = 0 }: { months?: number; days?: number }): string {
  const [y, m, d] = iso.split('-').map(Number)
  return toIsoDate(new Date(y, m - 1 + months, d + days))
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
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ') // "diciembre 2026", sin el "de"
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

/** Tu parte del saldo de una cuenta (todo, salvo en las compartidas con otro porcentaje). */
export function ownedBalance(a: Pick<Account, 'currentBalance' | 'ownedBalance'>): number {
  return a.ownedBalance ?? a.currentBalance
}

/** Si la cuenta solo es tuya en parte (las de otra persona, al 0 %, no cuentan aqui). */
export function isPartlyOwned(a: Pick<Account, 'ownershipPercent'>): boolean {
  return a.ownershipPercent != null && a.ownershipPercent > 0 && a.ownershipPercent < 100
}

/** Cuenta de otra persona (tu parte es 0 %): no suma en tu patrimonio, solo sirve para registrar sus traspasos. */
export function isOthersAccount(a: Pick<Account, 'ownershipPercent'>): boolean {
  return a.ownershipPercent === 0
}

/** Porcentaje en formato español: 40 → "40 %", 33.33 → "33,33 %". */
/** Interes anual con 2 decimales (ej. "2,50%"). */
export function formatRate(rate: number): string {
  return rate.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`
}

export const accountTypeLabels: Record<AccountType, string> = {
  CHECKING: 'Cuenta corriente',
  SAVINGS: 'Ahorro',
  REMUNERATED: 'Remunerada',
  DEPOSIT: 'Depósito',
  HOUSING: 'Cuenta vivienda',
  SHARED: 'Compartida',
  INVESTMENT: 'Inversión',
  BROKER: 'Bróker / inversión',
  PENSION: 'Plan de pensiones',
  CASH: 'Efectivo',
  LOAN: 'Préstamo',
  MORTGAGE: 'Hipoteca',
  CREDIT_CARD: 'Tarjeta de crédito',
  OTHER: 'Otra',
}

/**
 * Cuentas con el dinero bloqueado (depositos, inversiones, pensiones): no se ofrecen al registrar
 * ingresos y gastos, porque no se puede pagar ni cobrar directamente desde ellas.
 */
export const lockedAccountTypes: AccountType[] = ['DEPOSIT', 'INVESTMENT', 'BROKER', 'PENSION']

/**
 * Tipos de cuenta que se pueden crear desde el formulario.
 * INVESTMENT, PENSION y OTHER siguen existiendo en la API (para cuentas ya creadas) pero no se ofrecen:
 * las inversiones se registran como BROKER. Prestamos e hipotecas necesitan cuotas: aun no se ofrecen.
 */
export const basicAccountTypes: AccountType[] = ['CHECKING', 'SAVINGS', 'DEPOSIT', 'HOUSING', 'SHARED', 'BROKER', 'CASH']

/** Cada cuanto se cobran los intereses (null: al vencimiento). */
export const frequencyLabels: Record<Frequency, string> = {
  DAILY: 'Diario',
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quincenal',
  MONTHLY: 'Mensual',
  BIMONTHLY: 'Bimestral',
  QUARTERLY: 'Trimestral',
  FOUR_MONTHLY: 'Cuatrimestral',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
}

/**
 * Intereses brutos de un deposito al vencer: capital × TIN × dias / 365.
 * Es la misma formula (interes simple) que usa la API en /api/accounts/{id}/interest-estimate.
 */
export function depositInterest(principal: number, annualRate: number, openingDate: string, maturityDate: string): number {
  const days = (Date.parse(maturityDate) - Date.parse(openingDate)) / 86_400_000
  return Math.round((principal * annualRate * days) / 365) / 100
}

/** Tipos que exigen un interes anual en la API. */
export const ratedAccountTypes: AccountType[] = ['REMUNERATED', 'DEPOSIT', 'HOUSING', 'LOAN', 'MORTGAGE']

/** Tipos que pueden tener un interes anual, sin que sea obligatorio. */
export const optionalRateAccountTypes: AccountType[] = ['CHECKING']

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

/**
 * Periodo del mes anterior con el que comparar un mes. Si el mes es el actual (aun no ha terminado), solo hasta el mismo
 * dia: el 10 de enero se compara con el 1-10 de diciembre, no con diciembre entero (que saldria siempre "mejor").
 */
export interface ComparisonPeriod {
  /** yyyy-MM del mes anterior. */
  month: string
  /** Ultimo dia que cuenta, o null si cuenta el mes entero. */
  lastDay: number | null
  /** Para los textos: "1-10 dic" o "dic". */
  label: string
}

export function comparisonPeriod(month: string): ComparisonPeriod {
  const previous = shiftMonth(month, -1)
  const short = formatMonthShort(previous)
  if (month !== currentMonth()) return { month: previous, lastDay: null, label: short }
  const day = Number(today().slice(8, 10))
  const [y, m] = previous.split('-').map(Number)
  const daysInPrevious = new Date(y, m, 0).getDate()
  return day >= daysInPrevious ? { month: previous, lastDay: null, label: short } : { month: previous, lastDay: day, label: `${day === 1 ? '1' : `1-${day}`} ${short}` }
}

/** Si una fecha 'yyyy-MM-dd' cae en el periodo de comparacion. */
export function inComparisonPeriod(date: string, period: ComparisonPeriod): boolean {
  return date.startsWith(period.month) && (period.lastDay === null || Number(date.slice(8, 10)) <= period.lastDay)
}

/** Nombre corto del mes de 'yyyy-MM': 'dic'. */
export function formatMonthShort(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
}

// ---------- Cripto ----------

/** Cantidad de cripto: hasta 8 decimales, sin ceros sobrantes (0,0425). */
/** Cifras que se muestran como maximo en cantidades y precios de monedas. */
const MAX_DIGITS = 5

/** Decimales para no pasar de MAX_DIGITS cifras en total (las de la parte entera nunca se recortan). */
function digitOptions(value: number, minFraction: number): Intl.NumberFormatOptions {
  const abs = Math.abs(value)
  if (abs === 0) return { minimumFractionDigits: minFraction, maximumFractionDigits: minFraction }
  if (abs < 1) return { maximumSignificantDigits: MAX_DIGITS }
  const fraction = Math.max(0, MAX_DIGITS - (Math.floor(Math.log10(abs)) + 1))
  return { minimumFractionDigits: Math.min(minFraction, fraction), maximumFractionDigits: fraction }
}

/** Cantidad de una moneda con 5 cifras como mucho (0,0012345 / 1,2345 / 12.345). Se trunca: nunca muestra de mas. */
export function formatQuantity(quantity: number): string {
  return quantity.toLocaleString('es-ES', { ...digitOptions(quantity, 0), useGrouping: 'always', roundingMode: 'trunc' })
}

/**
 * Precio por unidad con 5 cifras siempre, contando el cero de delante (y rellenando con ceros):
 * 87.234 $ / 1.234,5 € / 12,340 € / 1,5000 € / 0,1234 €. Desde 100.000 no caben decimales y salen las cifras enteras.
 * Solo los precios de menos de una diezmilesima (que con 4 decimales saldrian a 0) muestran sus 2 primeras cifras.
 */
export function formatPrice(price: number | null | undefined, currency = 'EUR'): string {
  if (price == null) return '—'
  const abs = Math.abs(price)
  const format = (options: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat('es-ES', { style: 'currency', currency, useGrouping: 'always', ...options }).format(price)
  if (abs === 0) return format({ minimumFractionDigits: 4, maximumFractionDigits: 4 })
  if (abs < 0.0001) return format({ minimumSignificantDigits: 2, maximumSignificantDigits: 2 })
  const decimals = (value: number) => Math.max(0, MAX_DIGITS - Math.max(1, Math.floor(Math.log10(value)) + 1))
  let digits = decimals(abs)
  // Al redondear puede ganar una cifra entera (9,99996 -> 10,0000): entonces va un decimal menos
  const rounded = Number(abs.toFixed(digits))
  if (rounded >= 1 && decimals(rounded) < digits) digits = decimals(rounded)
  return format({ minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Cuanto tiene que multiplicarse un precio: ×2,35 / ×12,50. */
export function formatMultiplier(value: number): string {
  return '×' + value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Porcentaje con signo: +2,35% / −1,20%. */
export function formatSignedPercent(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return sign + Math.abs(value).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
}

/** Importe con signo: +762,50 € / −120,00 €. */
export function formatSignedMoney(value: number, currency = 'EUR'): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return sign + formatMoney(Math.abs(value), currency)
}

export const cryptoTransactionTypeLabels: Record<CryptoTransactionType, string> = {
  BUY: 'Compra',
  SELL: 'Venta',
  TRANSFER_IN: 'Entrada',
  TRANSFER_OUT: 'Salida',
  STAKING_REWARD: 'Staking',
  AIRDROP: 'Airdrop',
}