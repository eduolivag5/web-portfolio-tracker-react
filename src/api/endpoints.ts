import { api, LOGIN_PATH } from './client'
import type {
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
  CryptoTransaction,
  CryptoTransactionRequest,
  ExchangeRate,
  LoginResponse,
  NetWorth,
  Passkey,
  PasskeyCreationOptions,
  StepUpResponse,
  NetWorthEvolution,
  Transaction,
  TransactionFilters,
  TransactionRequest,
  TransactionType,
} from './types'

export const authApi = {
  /** Primer paso: si hay passkeys registradas devuelve PASSKEY_REQUIRED y el reto para el segundo. */
  login: (password: string) => api.post<LoginResponse>(LOGIN_PATH, { password }),
  /** Segundo paso: la respuesta firmada con la passkey (Face ID...). */
  loginWithPasskey: (flowToken: string, credential: object) =>
    api.post<LoginResponse>(`${LOGIN_PATH}/passkey`, { flowToken, credential }),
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
}

export const cryptoApi = {
  assets: () => api.get<CryptoAsset[]>('/api/crypto/assets'),
  /** Importes en `currency` (por defecto, la del precio: USD); los precios siempre van en USD. */
  holdings: (currency?: string) => api.get<CryptoHolding[]>('/api/crypto/assets/holdings', { currency }),
  createAsset: (data: CryptoAssetRequest) => api.post<CryptoAsset>('/api/crypto/assets', data),
  updateAsset: (id: number, data: CryptoAssetRequest) => api.put<CryptoAsset>(`/api/crypto/assets/${id}`, data),
  /** Borra la cripto y todas sus operaciones. */
  removeAsset: (id: number) => api.delete(`/api/crypto/assets/${id}`),
  transactions: (assetId?: number) => api.get<CryptoTransaction[]>('/api/crypto/transactions', { assetId }),
  createTransaction: (data: CryptoTransactionRequest) => api.post<CryptoTransaction>('/api/crypto/transactions', data),
  updateTransaction: (id: number, data: CryptoTransactionRequest) => api.put<CryptoTransaction>(`/api/crypto/transactions/${id}`, data),
  removeTransaction: (id: number) => api.delete(`/api/crypto/transactions/${id}`),
  /** Busca en CoinMarketCap por simbolo o nombre (a traves de la API). */
  search: (query: string) => api.get<CryptoMarketCoin[]>('/api/crypto/prices/search', { query }),
  /** Actualiza los precios; sin `force`, reutiliza la consulta de los ultimos 5 minutos. */
  refreshPrices: (force = false) => api.post<CryptoPriceRefresh>(`/api/crypto/prices/refresh?force=${force}`),
}