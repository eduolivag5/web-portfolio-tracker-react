// Tipos que reflejan los DTOs de la API (Spring Boot).
// Los importes llegan como numeros (BigDecimal) y las fechas como 'yyyy-MM-dd'.

export type TransactionType = 'INCOME' | 'EXPENSE'

export type PaymentMethod = 'CARD' | 'CASH' | 'TRANSFER' | 'BIZUM' | 'DIRECT_DEBIT' | 'OTHER'

export type AccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'REMUNERATED'
  | 'DEPOSIT'
  | 'INVESTMENT'
  | 'BROKER'
  | 'PENSION'
  | 'CASH'
  | 'LOAN'
  | 'MORTGAGE'
  | 'CREDIT_CARD'
  | 'OTHER'

export type Frequency = string

export interface Account {
  id: number
  name: string
  type: AccountType
  institution: string | null
  currency: string
  currentBalance: number
  active: boolean
  liability: boolean
  annualInterestRate: number | null
  interestFrequency: Frequency | null
  initialAmount: number | null
  openingDate: string | null
  maturityDate: string | null
  monthlyPayment: number | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface AccountRequest {
  name: string
  type: AccountType
  institution?: string | null
  currency?: string | null
  currentBalance: number
  active?: boolean | null
  annualInterestRate?: number | null
  interestFrequency?: Frequency | null
  initialAmount?: number | null
  openingDate?: string | null
  maturityDate?: string | null
  monthlyPayment?: number | null
  notes?: string | null
}

export interface Category {
  id: number
  name: string
  type: TransactionType
  color: string | null
  description: string | null
}

export interface CategoryRequest {
  name: string
  type: TransactionType
  color?: string | null
  description?: string | null
}

export interface Transaction {
  id: number
  type: TransactionType
  amount: number
  currency: string
  transactionDate: string
  description: string
  categoryId: number | null
  categoryName: string | null
  accountId: number | null
  accountName: string | null
  paymentMethod: PaymentMethod | null
  counterparty: string | null
  reimbursedTransactionId: number | null
  reimbursedAmount: number
  netAmount: number
  recurringTransactionId: number | null
  notes: string | null
}

export interface TransactionRequest {
  type: TransactionType
  amount: number
  currency?: string | null
  transactionDate: string
  description: string
  categoryId?: number | null
  accountId?: number | null
  paymentMethod?: PaymentMethod | null
  counterparty?: string | null
  reimbursedTransactionId?: number | null
  notes?: string | null
}

export interface TransactionFilters {
  from?: string
  to?: string
  type?: TransactionType
  categoryId?: number
  accountId?: number
  paymentMethod?: PaymentMethod
}

export interface CategoryTotal {
  categoryId: number | null
  categoryName: string | null
  total: number
}

export interface NetWorthPoint {
  date: string
  accounts: number
  investments: number
  crypto: number
  debts: number
  netWorth: number
}

export interface NetWorthForecastPoint {
  date: string
  netWorth: number
  low: number
  high: number
}

/** TREND: tendencia del historico. SAVINGS: ahorro medio de los movimientos (poco historico). NONE: sin datos. */
export type ForecastMethod = 'TREND' | 'SAVINGS' | 'NONE'

export interface NetWorthEvolution {
  currency: string
  history: NetWorthPoint[]
  forecast: NetWorthForecastPoint[]
  method: ForecastMethod
  monthlyChange: number | null
}

export interface BalanceUpdateRequest {
  balance: number
  date?: string | null
  notes?: string | null
}
