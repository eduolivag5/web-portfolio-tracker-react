import { investmentsApi } from '../api/endpoints'
import type { InvestmentsData } from '../lib/investments'
import { useApi } from './useApi'

/**
 * Datos de acciones, ETF y fondos (posiciones, activos y operaciones), con los precios al dia: se piden a la vez que
 * se actualizan los precios (la API reutiliza la consulta de los ultimos 100 s); las posiciones, en cuanto hay precios.
 */
export function useInvestmentsPage(currency: string) {
  return useApi<InvestmentsData>(['investments', 'page', currency], async () => {
    let priceError: unknown = null
    const prices = investmentsApi.refreshPrices().catch((err: unknown) => {
      priceError = err
      return null
    })
    const [refresh, holdings, assets, transactions] = await Promise.all([
      prices,
      prices.then(() => investmentsApi.holdings(currency)),
      investmentsApi.assets(),
      investmentsApi.transactions(),
    ])
    return { holdings, assets, transactions, refresh, priceError }
  })
}
