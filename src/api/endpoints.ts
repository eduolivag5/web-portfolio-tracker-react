import { api } from './client'
import type {
  Account,
  AccountRequest,
  BalanceUpdateRequest,
  Category,
  CategoryRequest,
  CategoryTotal,
  NetWorthEvolution,
  Transaction,
  TransactionFilters,
  TransactionRequest,
  TransactionType,
} from './types'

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
  evolution: (months = 12, forecastMonths = 12) => api.get<NetWorthEvolution>('/api/net-worth/evolution', { months, forecastMonths }),
}

export const categoriesApi = {
  list: (type?: TransactionType) => api.get<Category[]>('/api/categories', { type }),
  create: (data: CategoryRequest) => api.post<Category>('/api/categories', data),
  update: (id: number, data: CategoryRequest) => api.put<Category>(`/api/categories/${id}`, data),
  remove: (id: number) => api.delete(`/api/categories/${id}`),
}

export const transactionsApi = {
  list: (filters: TransactionFilters = {}) => api.get<Transaction[]>('/api/transactions', { ...filters }),
  totalsByCategory: (type: TransactionType, from: string, to: string) =>
    api.get<CategoryTotal[]>('/api/transactions/totals-by-category', { type, from, to }),
  create: (data: TransactionRequest) => api.post<Transaction>('/api/transactions', data),
  update: (id: number, data: TransactionRequest) => api.put<Transaction>(`/api/transactions/${id}`, data),
  remove: (id: number) => api.delete(`/api/transactions/${id}`),
}
