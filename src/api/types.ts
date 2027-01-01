// Tipos que reflejan los DTOs de la API (Spring Boot).
// Los importes llegan como numeros (BigDecimal) y las fechas como 'yyyy-MM-dd'.

export type TransactionType = 'INCOME' | 'EXPENSE'

export type PaymentMethod = 'CARD' | 'CASH' | 'TRANSFER' | 'BIZUM' | 'DIRECT_DEBIT' | 'OTHER'

export type AccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'REMUNERATED'
  | 'DEPOSIT'
  | 'HOUSING'
  | 'SHARED'
  | 'INVESTMENT'
  | 'BROKER'
  | 'PENSION'
  | 'CASH'
  | 'LOAN'
  | 'MORTGAGE'
  | 'CREDIT_CARD'
  | 'OTHER'

export type Frequency = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'BIMONTHLY' | 'QUARTERLY' | 'FOUR_MONTHLY' | 'SEMIANNUAL' | 'ANNUAL'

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
  /** Parte de la cuenta que es tuya, en % (100 si no es compartida). */
  ownershipPercent?: number
  /** Tu parte del saldo actual. */
  ownedBalance?: number
  /** Nombre de su tarjeta en Cartera (Apple Pay): los pagos con ella que llegan desde Atajos van a esta cuenta. */
  walletCardName?: string | null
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
  ownershipPercent?: number | null
  walletCardName?: string | null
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
  /** Grupo en el que se ha metido a mano ("Viaje Alemania"). */
  groupId: number | null
  groupName: string | null
}

/** Grupo de movimientos elegidos a mano, con lo que suman. */
export interface TransactionGroup {
  id: number
  name: string
  /** Sin contar las devoluciones, que ya restan en su gasto. */
  transactionCount: number
  /** Gastos ya descontadas sus devoluciones. */
  expenseTotal: number
  incomeTotal: number
  netTotal: number
  firstDate: string | null
  lastDate: string | null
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

// ---------- Traspasos y recurrentes ----------

/** Traspaso entre dos cuentas propias: no es ingreso ni gasto. Una cuenta va a null si se ha borrado. */
export interface Transfer {
  id: number
  fromAccountId: number | null
  fromAccountName: string | null
  toAccountId: number | null
  toAccountName: string | null
  amount: number
  currency: string
  receivedAmount: number
  receivedCurrency: string
  method: PaymentMethod
  transferDate: string
  description: string | null
  notes: string | null
  recurringTransferId: number | null
}

export interface TransferRequest {
  fromAccountId: number
  toAccountId: number
  amount: number
  receivedAmount?: number | null
  method?: PaymentMethod | null
  transferDate: string
  description?: string | null
  notes?: string | null
}

/** Ingreso o gasto que se repite (nomina, alquiler, suscripciones...). */
export interface RecurringTransaction {
  id: number
  type: TransactionType
  amount: number
  currency: string
  description: string
  frequency: Frequency
  startDate: string
  endDate: string | null
  /** null si ya ha terminado. */
  nextDate: string | null
  lastGeneratedDate: string | null
  monthlyAmount: number
  annualAmount: number
  subscription: boolean
  active: boolean
  categoryId: number | null
  categoryName: string | null
  accountId: number | null
  accountName: string | null
  notes: string | null
}

export interface RecurringTransactionRequest {
  type: TransactionType
  amount: number
  currency?: string | null
  description: string
  frequency: Frequency
  startDate: string
  endDate?: string | null
  subscription?: boolean | null
  active?: boolean | null
  categoryId?: number | null
  accountId?: number | null
  notes?: string | null
  /** Solo al crear: movimiento ya apuntado que es la primera repeticion. */
  fromTransactionId?: number | null
}

/** Traspaso recurrente entre cuentas propias (ej. ahorro mensual). */
export interface RecurringTransfer {
  id: number
  fromAccountId: number | null
  fromAccountName: string | null
  toAccountId: number | null
  toAccountName: string | null
  amount: number
  currency: string
  description: string | null
  frequency: Frequency
  startDate: string
  endDate: string | null
  nextDate: string | null
  lastGeneratedDate: string | null
  monthlyAmount: number
  annualAmount: number
  active: boolean
  notes: string | null
}

export interface RecurringTransferRequest {
  fromAccountId: number
  toAccountId: number
  amount: number
  description?: string | null
  frequency: Frequency
  startDate: string
  endDate?: string | null
  active?: boolean | null
  notes?: string | null
  /** Solo al crear: traspaso ya apuntado que es la primera repeticion. */
  fromTransferId?: number | null
}

export interface RecurringSummary {
  currency: string
  monthlyIncome: number
  monthlyExpenses: number
  monthlyNet: number
  activeSubscriptions: number
  monthlySubscriptions: number
  annualSubscriptions: number
}

export interface UpcomingTransaction {
  recurringTransactionId: number
  date: string
  type: TransactionType
  description: string
  amount: number
  currency: string
  subscription: boolean
}

export interface UpcomingTransfer {
  recurringTransferId: number
  date: string
  description: string | null
  amount: number
  currency: string
  fromAccountName: string
  toAccountName: string
}

export interface TransactionFilters {
  from?: string
  to?: string
  type?: TransactionType
  categoryId?: number
  accountId?: number
  paymentMethod?: PaymentMethod
  groupId?: number
}

export interface CategoryTotal {
  categoryId: number | null
  categoryName: string | null
  total: number
}

/** Patrimonio de hoy en la moneda base: cuentas + inversiones + cripto (a precio actual) - deudas. */
export interface NetWorth {
  date: string
  currency: string
  accounts: number
  investments: number
  crypto: number
  debts: number
  netWorth: number
  /** Activos en cartera que no se han sumado porque no tienen precio. */
  assetsWithoutPrice: string[]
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
  /** Ingresos menos gastos planificados acumulados hasta esa fecha, ya sumados a netWorth, low y high (negativo si se gasta mas de lo que entra). */
  planned: number
}

// ---------- Planificacion de ingresos y gastos ----------

/** ONCE: una vez, en un mes. MONTHLY: cada mes, desde un mes hasta otro (o sin fin). */
export type PlanFrequency = 'ONCE' | 'MONTHLY'

export interface PlannedMovement {
  id: number
  type: TransactionType
  name: string
  /** Importe total (en los mensuales, el de cada mes), aunque sea compartido. */
  amount: number
  /** Tu parte en porcentaje si es compartido (50 con tu pareja). null = todo tuyo. */
  sharePercent: number | null
  /** Lo que te toca a ti: el importe o tu parte. Es lo que cuenta en los totales y en la prevision. */
  ownedAmount: number
  currency: string
  frequency: PlanFrequency
  /** yyyy-MM */
  startMonth: string
  /** yyyy-MM, solo mensuales. null = sin fin. */
  endMonth: string | null
  categoryId: number | null
  categoryName: string | null
  done: boolean
  notes: string | null
}

export interface PlannedMovementRequest {
  type: TransactionType
  name: string
  amount: number
  sharePercent?: number | null
  currency?: string | null
  frequency: PlanFrequency
  startMonth: string
  endMonth?: string | null
  categoryId?: number | null
  done?: boolean
  notes?: string | null
}

/** TREND: tendencia del historico. SAVINGS: ahorro medio de los movimientos (poco historico). NONE: sin datos. */
export type ForecastMethod = 'TREND' | 'SAVINGS' | 'NONE'

/** Valor de 1 unidad de `currency` en la moneda base (EUR). */
export interface ExchangeRate {
  id: number
  currency: string
  baseCurrency: string
  rate: number
  date: string
}

/** Saldo de una cuenta mes a mes, sus intereses y la prevision. */
export interface AccountEvolution {
  accountId: number
  currency: string
  /** TIN en %, solo si la cuenta genera intereses. */
  annualInterestRate: number | null
  /** Lo que entra en un mes habitual sin intereses ni recurrentes (mediana de los ultimos 6 meses). */
  monthlyContribution: number
  /** Meses completos con los que se calcula monthlyContribution; 0 si hay menos de 3 y no se estima. */
  contributionMonths: number
  /** Efecto de los recurrentes y traspasos fijos previstos en toda la prevision. */
  forecastRecurring: number
  interestReceived: number
  forecastInterest: number
  history: { date: string; balance: number; interest: number; recurring: number }[]
  /** Fin de este mes y de los 12 siguientes. */
  forecast: { date: string; balance: number; interest: number; recurring: number; other: number; withoutInterest: number }[]
}

/** Vacaciones de un año. */
export interface VacationPlan {
  year: number
  allowance: number
  /** Dias elegidos (AAAA-MM-DD), ordenados. */
  days: string[]
}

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

// ---------- Cripto ----------

export interface CryptoAsset {
  id: number
  symbol: string
  name: string
  /** Id de CoinMarketCap: con el, los precios se actualizan solos. */
  externalId: string | null
  currentPrice: number | null
  priceCurrency: string
  priceUpdatedAt: string | null
  notes: string | null
  /** Precio por unidad al que se quiere vender (en `targetPriceCurrency`); null sin objetivo. */
  targetPrice: number | null
  targetPriceCurrency: string | null
}

export interface CryptoAssetRequest {
  symbol: string
  name: string
  externalId?: string | null
  currentPrice?: number | null
  priceCurrency?: string | null
  notes?: string | null
}

/** Posicion calculada a partir de las operaciones. */
export interface CryptoHolding {
  assetId: number
  symbol: string
  name: string
  quantity: number
  /** Total gastado en compras (comisiones incluidas). */
  totalInvested: number
  /** Total cobrado en ventas (menos comisiones). */
  totalSoldProceeds: number
  /** Coste medio por unidad de lo que queda, en `priceCurrency`. */
  averageBuyPrice: number | null
  currentPrice: number | null
  currentValue: number | null
  /** Coste de lo que queda (metodo del coste medio). */
  costBasis: number
  /** Valor actual - coste de lo que queda. */
  unrealizedProfitLoss: number | null
  /** Beneficio de las ventas: cobrado - coste de lo vendido. */
  realizedProfitLoss: number
  /** No realizado + realizado (null sin precio si aun queda cantidad). */
  totalProfitLoss: number | null
  /** Moneda de los importes (invertido, ventas, valor y ganancia). */
  currency: string
  /** Moneda de los precios (actual y medio de compra): USD, la de CoinMarketCap. */
  priceCurrency: string
}

export type CryptoTransactionType = 'BUY' | 'SELL' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'STAKING_REWARD' | 'AIRDROP'

export interface CryptoTransaction {
  id: number
  assetId: number
  assetSymbol: string
  type: CryptoTransactionType
  quantity: number
  pricePerUnit: number | null
  totalFiat: number | null
  fiatCurrency: string
  fee: number | null
  feeCurrency: string | null
  /** 'yyyy-MM-ddTHH:mm:ss' */
  transactionDate: string
  platform: string | null
  txHash: string | null
  notes: string | null
}

export interface CryptoTransactionRequest {
  assetId: number
  type: CryptoTransactionType
  quantity: number
  pricePerUnit?: number | null
  fiatCurrency?: string | null
  fee?: number | null
  feeCurrency?: string | null
  transactionDate: string
  platform?: string | null
  txHash?: string | null
  notes?: string | null
}

/** Moneda del mercado (CoinMarketCap) para buscarla y darla de alta. */
export interface CryptoMarketCoin {
  cmcId: string
  symbol: string
  name: string
  rank: number | null
  price: number | null
  percentChange24h: number | null
  currency: string
  logoUrl: string
}

export interface CryptoPriceRefresh {
  quotes: { assetId: number; symbol: string; price: number; percentChange24h: number | null; currency: string }[]
  /** Simbolos sin id de CoinMarketCap. */
  notLinked: string[]
  refreshedAt: string
}
// ---------- Autenticacion y passkeys (Face ID...) ----------

/** Descriptor de una passkey registrada (WebAuthn). Los binarios van en Base64URL. */
export interface PasskeyDescriptor {
  type: 'public-key'
  id: string
  transports: string[] | null
}

/** Opciones para navigator.credentials.get (segundo paso del login). */
export interface PasskeyRequestOptions {
  challenge: string
  rpId: string
  timeout: number
  userVerification: UserVerificationRequirement
  allowCredentials: PasskeyDescriptor[]
}

/** Opciones para navigator.credentials.create (alta de una passkey). */
export interface PasskeyCreationOptions {
  challenge: string
  rp: { id: string; name: string }
  user: { id: string; name: string; displayName: string }
  pubKeyCredParams: { type: 'public-key'; alg: number }[]
  timeout: number
  attestation: AttestationConveyancePreference
  authenticatorSelection: { residentKey: ResidentKeyRequirement; userVerification: UserVerificationRequirement }
  excludeCredentials: PasskeyDescriptor[]
}

/** Resultado de un paso del login: el token, o el reto que hay que firmar con una passkey. */
export type LoginResponse =
  | {
      status: 'AUTHENTICATED'
      token: string
      tokenType: string
      expiresAt: string
      /** Solo si se pidio recordar este navegador. */
      trustedDevice?: { deviceId: string; expiresAt: string }
    }
  | { status: 'PASSKEY_REQUIRED'; passkey: { flowToken: string; options: PasskeyRequestOptions } }

/** Navegador recordado: en el basta la llave de acceso para entrar, hasta que caduca. */
export interface TrustedDeviceInfo {
  id: number
  deviceId: string
  name: string
  createdAt: string
  expiresAt: string
  lastUsedAt: string | null
}

/** Confirmacion de una accion sensible: el token para la cabecera X-Step-Up, o el reto que hay que firmar antes. */
export type StepUpResponse =
  | { status: 'GRANTED'; stepUpToken: string }
  | { status: 'PASSKEY_REQUIRED'; passkey: { flowToken: string; options: PasskeyRequestOptions } }

export interface Passkey {
  id: number
  name: string
  createdAt: string
  lastUsedAt: string | null
  /** Sincronizada entre dispositivos (p. ej. por iCloud Llavero). */
  synced: boolean
}

// ---------- Presupuesto (objetivos mensuales) ----------

export type BudgetRuleKind = 'SAVINGS' | 'CATEGORY'

/** Objetivo que se repite cada mes: ahorrar al menos `amount`, o gastar como mucho `amount` en una categoria. */
export interface BudgetRule {
  id: number
  kind: BudgetRuleKind
  categoryId: number | null
  categoryName: string | null
  categoryIcon: string | null
  amount: number
  /** 'yyyy-MM' */
  startMonth: string
  endMonth: string | null
}

export interface BudgetRuleRequest {
  kind: BudgetRuleKind
  categoryId?: number | null
  amount: number
  /** 'yyyy-MM'; por defecto, el mes actual (solo al crear). */
  startMonth?: string | null
}

export interface BudgetCategoryStatus {
  categoryId: number
  categoryName: string
  categoryIcon: string | null
  limit: number
  spent: number
  /** Negativo si se ha pasado. */
  remaining: number
  exceeded: boolean
}

export interface BudgetMonthStatus {
  /** 'yyyy-MM' */
  month: string
  income: number
  expense: number
  savings: number
  savingsGoal: number | null
  /** null si no tenia objetivo o si es el mes actual. */
  savingsMet: boolean | null
  categories: BudgetCategoryStatus[]
  /** null si no tenia objetivos o si es el mes actual. */
  allMet: boolean | null
}

export interface BudgetOverview {
  /** Del mas antiguo al actual (incluido). */
  months: BudgetMonthStatus[]
  current: {
    daysInMonth: number
    /** Contando hoy. */
    daysLeft: number
    pendingIncome: number
    pendingExpense: number
    /** Ahorro a fin de mes si no se gasta nada mas que los recurrentes pendientes. */
    projectedSavings: number
    /** Lo que se puede gastar cumpliendo el objetivo de ahorro; negativo si ya no llega. */
    canSpend: number
    canSpendPerDay: number
  }
  streak: number
  monthsEvaluated: number
  monthsMet: number
  averageSavings: number | null
  averageExpense: number | null
}

// ---------- Evolucion de la cartera de cripto ----------

export interface CryptoEvolutionPoint {
  /** 'yyyy-MM-dd' */
  date: string
  /** Valor de la cartera ese dia. */
  value: number
  /** Todo lo aportado hasta ese dia (suma de las compras). */
  contributed: number
  /** Todo lo retirado hasta ese dia (suma de lo cobrado en ventas). */
  withdrawn: number
}

export interface CryptoEvolution {
  currency: string
  points: CryptoEvolutionPoint[]
  /** Monedas sin historico de precios (se valoran al precio actual). */
  withoutHistory: string[]
}

// ---------- Inversiones: acciones, ETF y fondos ----------

export type InvestmentAssetType = 'STOCK' | 'ETF' | 'MUTUAL_FUND' | 'BOND' | 'OTHER'

export interface InvestmentAsset {
  id: number
  symbol: string
  isin: string | null
  name: string
  type: InvestmentAssetType
  /** Moneda de cotizacion. */
  currency: string
  currentPrice: number | null
  priceUpdatedAt: string | null
  notes: string | null
  /** Simbolo en Yahoo Finance: con el, el precio se actualiza solo. */
  priceSymbol: string | null
  /** Variacion del precio en la ultima sesion, en %. */
  dayChangePercent: number | null
  targetPrice: number | null
  targetPriceCurrency: string | null
}

export interface InvestmentHolding {
  assetId: number
  symbol: string
  name: string
  type: InvestmentAssetType
  quantity: number
  /** Coste de lo que queda (en `currency`). */
  costBasis: number
  /** Coste medio por titulo, en `priceCurrency`. */
  averageCost: number | null
  currentPrice: number | null
  currentValue: number | null
  unrealizedProfitLoss: number | null
  realizedProfitLoss: number
  netDividends: number
  /** Moneda de los importes. */
  currency: string
  totalInvested: number
  totalSoldProceeds: number
  totalProfitLoss: number | null
  /** Moneda del precio y del coste medio (la de cotizacion). */
  priceCurrency: string
  dayChangePercent: number | null
}

export type InvestmentTransactionType = 'BUY' | 'SELL' | 'DIVIDEND' | 'SPLIT'

export interface InvestmentTransaction {
  id: number
  assetId: number
  assetSymbol: string
  type: InvestmentTransactionType
  quantity: number | null
  pricePerUnit: number | null
  grossAmount: number | null
  fee: number | null
  tax: number | null
  currency: string
  /** 'yyyy-MM-dd' */
  transactionDate: string
  accountId: number | null
  accountName: string | null
  notes: string | null
}

export interface InvestmentTransactionRequest {
  assetId: number
  type: InvestmentTransactionType
  quantity: number | null
  pricePerUnit: number | null
  grossAmount: number | null
  fee: number | null
  tax: number | null
  transactionDate: string
  accountId: number | null
  notes: string | null
}

export interface MarketSearchResult {
  /** Simbolo en Yahoo Finance. */
  symbol: string
  name: string
  type: InvestmentAssetType
  exchange: string | null
  /** Id del activo si ya esta dado de alta. */
  assetId: number | null
}

export interface InvestmentPriceRefresh {
  quotes: { assetId: number; symbol: string; price: number; changePercent: number | null; currency: string }[]
  notLinked: string[]
  refreshedAt: string
}

// ---------- Compras y ventas recurrentes ----------

export type TradeSide = 'BUY' | 'SELL'

export interface RecurringInvestment {
  id: number
  cryptoAssetId: number | null
  investmentAssetId: number | null
  symbol: string
  name: string
  /** 'CRYPTO' o el tipo de la accion o fondo. */
  assetType: 'CRYPTO' | InvestmentAssetType
  /** Id de CoinMarketCap (logo de las cripto). */
  externalId: string | null
  side: TradeSide
  amount: number | null
  quantity: number | null
  currency: string
  fee: number | null
  platform: string | null
  frequency: Frequency
  startDate: string
  endDate: string | null
  nextDate: string | null
  lastGeneratedDate: string | null
  active: boolean
  /** Por que se paro sola. */
  lastError: string | null
  notes: string | null
}

export interface RecurringInvestmentRequest {
  cryptoAssetId: number | null
  investmentAssetId: number | null
  side: TradeSide
  amount: number | null
  quantity: number | null
  currency: string | null
  fee: number | null
  platform: string | null
  frequency: Frequency
  startDate: string
  endDate: string | null
  active: boolean
  notes: string | null
}
