import { api, LOGIN_PATH } from './client'
import type {
  AccountEvolution,
  VacationPlan,
  Account,
  AccountRequest,
  BalanceUpdateRequest,
  Category,
  CategoryRequest,
  CategoryTotal,
  CryptoAsset,
  CryptoAssetRequest,
  CryptoHolding,
  CryptoMarketCoin,
  CryptoPriceRefresh,
  CryptoEvolution,
  CryptoTransaction,
  CryptoTransactionRequest,
  ExchangeRate,
  InvestmentAsset,
  InvestmentHolding,
  InvestmentPriceRefresh,
  InvestmentTransaction,
  InvestmentTransactionRequest,
  LoginResponse,
  MarketSearchResult,
  RecurringInvestment,
  RecurringInvestmentRequest,
  RecurringSummary,
  RecurringTransaction,
  RecurringTransactionRequest,
  RecurringTransfer,
  RecurringTransferRequest,
  TransferRequest,
  Transfer,
  UpcomingTransaction,
  UpcomingTransfer,
  NetWorth,
  Passkey,
  PasskeyCreationOptions,
  StepUpResponse,
  TrustedDeviceInfo,
  NetWorthEvolution,
  Transaction,
  BudgetOverview,
  BudgetRule,
  BudgetRuleRequest,
  TransactionFilters,
  TransactionGroup,
  TransactionRequest,
  TransactionType,
  PlannedMovement,
  PlannedMovementRequest,
} from './types'

export const authApi = {
  /** Primer paso: si hay passkeys registradas devuelve PASSKEY_REQUIRED y el reto para el segundo. */
  login: (password: string) => api.post<LoginResponse>(LOGIN_PATH, { password }),
  /** Segundo paso: la respuesta firmada con la passkey (Face ID...). */
  loginWithPasskey: (flowToken: string, credential: object, device?: { name: string; publicKey: string }) =>
    api.post<LoginResponse>(`${LOGIN_PATH}/passkey`, { flowToken, credential, device }),
  /** Desde un dispositivo de confianza, sin clave: el reto que firman el navegador y la passkey. */
  deviceOptions: (deviceId: string) => api.post<LoginResponse>(`${LOGIN_PATH}/device/options`, { deviceId }),
  loginWithDevice: (flowToken: string, signature: string, credential: object) =>
    api.post<LoginResponse>(`${LOGIN_PATH}/device`, { flowToken, signature, credential }),
}

/** Navegadores recordados (en ellos basta la llave de acceso). */
export const devicesApi = {
  list: () => api.get<TrustedDeviceInfo[]>('/api/auth/devices'),
  remove: (id: number) => api.delete(`/api/auth/devices/${id}`),
}

/** Cabecera con la confirmacion reciente (step-up) que exigen las acciones sensibles. */
const stepUpHeader = (stepUpToken?: string) => (stepUpToken ? { 'X-Step-Up': stepUpToken } : undefined)

export const passkeysApi = {
  list: () => api.get<Passkey[]>('/api/auth/passkeys'),
  /** Si ya hay passkeys, exige confirmar antes con una (ver stepUpApi). */
  registrationOptions: (stepUpToken?: string) =>
    api.post<{ flowToken: string; options: PasskeyCreationOptions }>(
      '/api/auth/passkeys/registration-options',
      undefined,
      stepUpHeader(stepUpToken),
    ),
  register: (flowToken: string, name: string, credential: object) =>
    api.post<Passkey>('/api/auth/passkeys', { flowToken, name, credential }),
  remove: (id: number, stepUpToken: string) => api.delete(`/api/auth/passkeys/${id}`, stepUpHeader(stepUpToken)),
}

/** Confirmar con una passkey una accion sensible (anadir o eliminar passkeys). */
export const stepUpApi = {
  options: () => api.post<StepUpResponse>('/api/auth/step-up/options'),
  verify: (flowToken: string, credential: object) => api.post<StepUpResponse>('/api/auth/step-up', { flowToken, credential }),
}

export const accountsApi = {
  list: (onlyActive = false) => api.get<Account[]>('/api/accounts', { onlyActive }),
  totalBalance: () => api.get<{ totalBalance: number }>('/api/accounts/total-balance'),
  create: (data: AccountRequest) => api.post<Account>('/api/accounts', data),
  update: (id: number, data: AccountRequest) => api.put<Account>(`/api/accounts/${id}`, data),
  remove: (id: number) => api.delete(`/api/accounts/${id}`),
  /** Registra el saldo en una fecha (hoy si no se indica); las fechas pasadas solo van al historico. */
  recordBalance: (id: number, data: BalanceUpdateRequest) => api.post(`/api/accounts/${id}/balance`, data),
  /** Saldo de los ultimos 12 meses, intereses y prevision hasta dentro de 12 meses. */
  evolution: (id: number, forecastMonths = 12, net = false) =>
    api.get<AccountEvolution>(`/api/accounts/${id}/evolution`, { months: 12, forecastMonths, net }),
}

export const syncApi = {
  /** Huella de los datos: cambia con cualquier alta, cambio o borrado. */
  version: () => api.get<{ version: string }>('/api/sync'),
}

export const vacationsApi = {
  get: (year: number) => api.get<VacationPlan>(`/api/vacations/${year}`),
  save: (year: number, data: { allowance: number; days: string[] }) => api.put<VacationPlan>(`/api/vacations/${year}`, data),
}

export const netWorthApi = {
  current: () => api.get<NetWorth>('/api/net-worth'),
  evolution: (months = 12, forecastMonths = 12) => api.get<NetWorthEvolution>('/api/net-worth/evolution', { months, forecastMonths }),
}

export const exchangeRatesApi = {
  /** Ultimo tipo de cada divisa respecto a la moneda base. */
  latest: () => api.get<ExchangeRate[]>('/api/exchange-rates'),
}

export const categoriesApi = {
  list: (type?: TransactionType) => api.get<Category[]>('/api/categories', { type }),
  create: (data: CategoryRequest) => api.post<Category>('/api/categories', data),
  update: (id: number, data: CategoryRequest) => api.put<Category>(`/api/categories/${id}`, data),
  remove: (id: number) => api.delete(`/api/categories/${id}`),
}

export const transactionsApi = {
  list: (filters: TransactionFilters = {}) => api.get<Transaction[]>('/api/transactions', { ...filters }),
  get: (id: number) => api.get<Transaction>(`/api/transactions/${id}`),
  totalsByCategory: (type: TransactionType, from: string, to: string) =>
    api.get<CategoryTotal[]>('/api/transactions/totals-by-category', { type, from, to }),
  create: (data: TransactionRequest) => api.post<Transaction>('/api/transactions', data),
  update: (id: number, data: TransactionRequest) => api.put<Transaction>(`/api/transactions/${id}`, data),
  remove: (id: number) => api.delete(`/api/transactions/${id}`),
  /** Devoluciones de un gasto, sean del mes que sean. */
  reimbursements: (id: number) => api.get<Transaction[]>(`/api/transactions/${id}/reimbursements`),
}

export const budgetPlanApi = {
  overview: (months = 120) => api.get<BudgetOverview>('/api/budget-plan/overview', { months }),
  rules: () => api.get<BudgetRule[]>('/api/budget-plan/rules'),
  create: (data: BudgetRuleRequest) => api.post<BudgetRule>('/api/budget-plan/rules', data),
  /** Cambia la cantidad desde este mes (los anteriores se quedan con la que tenian). */
  updateAmount: (id: number, amount: number) => api.put<BudgetRule>(`/api/budget-plan/rules/${id}`, { amount }),
  /** Deja de aplicar desde este mes. */
  remove: (id: number) => api.delete(`/api/budget-plan/rules/${id}`),
}

export const groupsApi = {
  list: () => api.get<TransactionGroup[]>('/api/transaction-groups'),
  get: (id: number) => api.get<TransactionGroup>(`/api/transaction-groups/${id}`),
  create: (name: string) => api.post<TransactionGroup>('/api/transaction-groups', { name }),
  rename: (id: number, name: string) => api.put<TransactionGroup>(`/api/transaction-groups/${id}`, { name }),
  remove: (id: number) => api.delete(`/api/transaction-groups/${id}`),
  /** Mete los movimientos en el grupo (si estaban en otro, pasan a este). */
  add: (id: number, transactionIds: number[]) => api.post<TransactionGroup>(`/api/transaction-groups/${id}/transactions`, { transactionIds }),
  /** Saca los movimientos de su grupo. */
  ungroup: (transactionIds: number[]) => api.post<void>('/api/transaction-groups/ungroup', { transactionIds }),
}

export const plannedMovementsApi = {
  list: (year?: number) => api.get<PlannedMovement[]>(`/api/planned-movements${year != null ? `?year=${year}` : ''}`),
  create: (data: PlannedMovementRequest) => api.post<PlannedMovement>('/api/planned-movements', data),
  update: (id: number, data: PlannedMovementRequest) => api.put<PlannedMovement>(`/api/planned-movements/${id}`, data),
  remove: (id: number) => api.delete(`/api/planned-movements/${id}`),
}

export const transfersApi = {
  list: (filters: { from?: string; to?: string; accountId?: number } = {}) => api.get<Transfer[]>('/api/transfers', { ...filters }),
  create: (data: TransferRequest) => api.post<Transfer>('/api/transfers', data),
  update: (id: number, data: TransferRequest) => api.put<Transfer>(`/api/transfers/${id}`, data),
  remove: (id: number) => api.delete(`/api/transfers/${id}`),
}

/** Ingresos y gastos que se repiten, y suscripciones. */
export const recurringApi = {
  list: () => api.get<RecurringTransaction[]>('/api/recurring-transactions'),
  summary: () => api.get<RecurringSummary[]>('/api/recurring-transactions/summary'),
  upcoming: (days = 30) => api.get<UpcomingTransaction[]>('/api/recurring-transactions/upcoming', { days }),
  create: (data: RecurringTransactionRequest) => api.post<RecurringTransaction>('/api/recurring-transactions', data),
  update: (id: number, data: RecurringTransactionRequest) => api.put<RecurringTransaction>(`/api/recurring-transactions/${id}`, data),
  remove: (id: number) => api.delete(`/api/recurring-transactions/${id}`),
}

/** Traspasos recurrentes entre cuentas propias. */
export const recurringTransfersApi = {
  list: () => api.get<RecurringTransfer[]>('/api/recurring-transfers'),
  upcoming: (days = 30) => api.get<UpcomingTransfer[]>('/api/recurring-transfers/upcoming', { days }),
  create: (data: RecurringTransferRequest) => api.post<RecurringTransfer>('/api/recurring-transfers', data),
  update: (id: number, data: RecurringTransferRequest) => api.put<RecurringTransfer>(`/api/recurring-transfers/${id}`, data),
  remove: (id: number) => api.delete(`/api/recurring-transfers/${id}`),
}

export const cryptoApi = {
  assets: () => api.get<CryptoAsset[]>('/api/crypto/assets'),
  /** Importes en `currency` (por defecto, la del precio: USD); los precios siempre van en USD. */
  holdings: (currency?: string) => api.get<CryptoHolding[]>('/api/crypto/assets/holdings', { currency }),
  createAsset: (data: CryptoAssetRequest) => api.post<CryptoAsset>('/api/crypto/assets', data),
  updateAsset: (id: number, data: CryptoAssetRequest) => api.put<CryptoAsset>(`/api/crypto/assets/${id}`, data),
  /** Borra la cripto y todas sus operaciones. */
  removeAsset: (id: number) => api.delete(`/api/crypto/assets/${id}`),
  /** Pone el precio objetivo de venta (o lo quita con `price: null`). */
  setTargetPrice: (id: number, price: number | null, currency: string) =>
    api.put<CryptoAsset>(`/api/crypto/assets/${id}/target-price`, { price, currency }),
  transactions: (assetId?: number) => api.get<CryptoTransaction[]>('/api/crypto/transactions', { assetId }),
  createTransaction: (data: CryptoTransactionRequest) => api.post<CryptoTransaction>('/api/crypto/transactions', data),
  updateTransaction: (id: number, data: CryptoTransactionRequest) => api.put<CryptoTransaction>(`/api/crypto/transactions/${id}`, data),
  removeTransaction: (id: number) => api.delete(`/api/crypto/transactions/${id}`),
  /** Busca en CoinMarketCap por simbolo o nombre (a traves de la API). */
  search: (query: string) => api.get<CryptoMarketCoin[]>('/api/crypto/prices/search', { query }),
  /** Actualiza los precios; sin `force`, reutiliza la consulta de los ultimos 100 segundos. */
  refreshPrices: (force = false) => api.post<CryptoPriceRefresh>(`/api/crypto/prices/refresh?force=${force}`),
  /** Valor de la cartera cada dia del ultimo año y lo aportado hasta entonces. */
  evolution: (currency: string) => api.get<CryptoEvolution>('/api/crypto/evolution', { days: 365, currency }),
}

/** Acciones, ETF y fondos (precios de Yahoo Finance), evolucion de todas las inversiones y compras/ventas recurrentes. */
export const investmentsApi = {
  assets: () => api.get<InvestmentAsset[]>('/api/investments/assets'),
  holdings: (currency: string) => api.get<InvestmentHolding[]>('/api/investments/assets/holdings', { currency }),
  /** Da de alta un valor de Yahoo Finance (o devuelve el que ya existe). */
  createFromMarket: (symbol: string) => api.post<InvestmentAsset>('/api/investments/assets/from-market', { symbol }),
  /** Borra el activo y todas sus operaciones. */
  removeAsset: (id: number) => api.delete(`/api/investments/assets/${id}`),
  setTargetPrice: (id: number, price: number | null, currency: string) =>
    api.put<InvestmentAsset>(`/api/investments/assets/${id}/target-price`, { price, currency }),
  transactions: (assetId?: number) => api.get<InvestmentTransaction[]>('/api/investments/transactions', { assetId }),
  createTransaction: (data: InvestmentTransactionRequest) => api.post<InvestmentTransaction>('/api/investments/transactions', data),
  updateTransaction: (id: number, data: InvestmentTransactionRequest) => api.put<InvestmentTransaction>(`/api/investments/transactions/${id}`, data),
  removeTransaction: (id: number) => api.delete(`/api/investments/transactions/${id}`),
  /** Busca acciones, ETF y fondos por nombre, ticker o ISIN. */
  search: (q: string) => api.get<MarketSearchResult[]>('/api/investments/search', { q }),
  /** Actualiza los precios; sin `force`, reutiliza la consulta de los ultimos 100 segundos. */
  refreshPrices: (force = false) => api.post<InvestmentPriceRefresh>(`/api/investments/prices/refresh?force=${force}`),
  /** Valor de todas las inversiones (cripto incluida) cada dia del ultimo año y lo aportado y retirado. */
  evolution: (currency: string) => api.get<CryptoEvolution>('/api/investments/evolution', { days: 365, currency }),
  recurring: () => api.get<RecurringInvestment[]>('/api/investments/recurring'),
  createRecurring: (data: RecurringInvestmentRequest) => api.post<RecurringInvestment>('/api/investments/recurring', data),
  updateRecurring: (id: number, data: RecurringInvestmentRequest) => api.put<RecurringInvestment>(`/api/investments/recurring/${id}`, data),
  removeRecurring: (id: number) => api.delete(`/api/investments/recurring/${id}`),
}