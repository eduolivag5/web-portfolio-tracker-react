// Consultas que usan varias paginas: misma clave y misma funcion en todas, para que compartan la cache y para poder
// pedirlas por adelantado (prefetchCommon) antes de que se abra la pagina que las necesita.
import type { QueryClient } from '@tanstack/react-query'
import { currentMonth, monthRange, shiftMonth } from '../lib/format'
import { accountsApi, budgetPlanApi, categoriesApi, groupsApi, netWorthApi, plannedMovementsApi, recurringApi, transactionsApi, transfersApi, vacationsApi } from './endpoints'

/** Meses que se ven en el inicio (graficos de flujo y categorias). */
export const DASHBOARD_MONTHS = 6

type Query<T> = readonly [key: readonly unknown[], fetcher: () => Promise<T>]

const query = <T>(key: readonly unknown[], fetcher: () => Promise<T>): Query<T> => [key, fetcher] as const

export const queries = {
  accounts: (onlyActive = false) => query(['accounts', { onlyActive }], () => accountsApi.list(onlyActive)),
  vacations: (year: number) => query(['vacations', year], () => vacationsApi.get(year)),
  accountEvolution: (id: number, forecastMonths = 12, net = false) =>
    query(['accounts', id, 'evolution', forecastMonths, net], () => accountsApi.evolution(id, forecastMonths, net)),
  categories: () => query(['categories'], () => categoriesApi.list()),
  /** Patrimonio actual. Los precios de cripto se ponen al dia aparte (usePriceRefresh), sin hacer esperar a esto. */
  netWorth: () => query(['net-worth', 'current'], () => netWorthApi.current()),
  netWorthEvolution: () => query(['net-worth', 12, 12], () => netWorthApi.evolution(12, 12)),
  /** Movimientos del mes y del anterior (para comparar). Cada resultado lleva su mes. */
  monthTransactions: (month: string) =>
    query(['transactions', 'month', month], async () => ({
      month,
      list: await transactionsApi.list({ from: monthRange(shiftMonth(month, -1)).from, to: monthRange(month).to }),
    })),
  monthTransfers: (month: string) =>
    query(['transfers', 'month', month], async () => ({ month, list: await transfersApi.list(monthRange(month)) })),
  /** Movimientos de los ultimos meses que se ven en el inicio. */
  dashboardTransactions: (month: string) => {
    const from = monthRange(shiftMonth(month, -(DASHBOARD_MONTHS - 1))).from
    const to = monthRange(month).to
    return query(['transactions', from, to], () => transactionsApi.list({ from, to }))
  },
  recurringSummary: () => query(['recurring', 'summary'], () => recurringApi.summary()),
  groups: () => query(['transaction-groups'], () => groupsApi.list()),
  plannedMovements: () => query(['planned-movements'], () => plannedMovementsApi.list()),
  budgetOverview: () => query(['budget-plan', 'overview'], () => budgetPlanApi.overview()),
}

/**
 * Pide en segundo plano lo que usan las paginas principales, para que al abrirlas ya este en la cache. Lo que ya
 * esta guardado y es reciente no se vuelve a pedir.
 */
export function prefetchCommon(queryClient: QueryClient) {
  const month = currentMonth()
  const list: Query<unknown>[] = [
    queries.netWorth(),
    queries.accounts(true),
    queries.dashboardTransactions(month),
    queries.categories(),
    queries.netWorthEvolution(),
    queries.monthTransactions(month),
    queries.monthTransfers(month),
    queries.accounts(false),
    queries.recurringSummary(),
    queries.groups(),
    queries.budgetOverview(),
  ]
  for (const [queryKey, queryFn] of list) void queryClient.prefetchQuery({ queryKey, queryFn })
}
