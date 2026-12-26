import { cryptoApi, exchangeRatesApi } from '../api/endpoints'
import type { CryptoPriceRefresh } from '../api/types'
import type { Fiat, PageData } from '../lib/crypto'
import { useApi } from './useApi'

/**
 * Datos de cripto (posiciones, monedas, operaciones, precios y tipo de cambio), compartidos por el
 * resumen y la pagina de operaciones: misma clave de cache, asi que pasar de una a otra es instantaneo.
 * Primero se actualizan los precios (la API reutiliza la consulta de los ultimos 5 min) y luego se leen las posiciones.
 */
export function useCryptoPage(currency: Fiat) {
  return useApi<PageData>(['crypto', 'page', currency], async () => {
    let refresh: CryptoPriceRefresh | null = null
    let priceError: unknown = null
    try {
      refresh = await cryptoApi.refreshPrices()
    } catch (err) {
      priceError = err
    }
    const [holdings, assets, transactions, rates] = await Promise.all([
      cryptoApi.holdings(currency),
      cryptoApi.assets(),
      cryptoApi.transactions(),
      exchangeRatesApi.latest().catch(() => []),
    ])
    const usdRate = rates.find((r) => r.currency === 'USD' && r.baseCurrency === 'EUR') ?? null
    return { holdings, assets, transactions, refresh, priceError, usdRate }
  })
}
