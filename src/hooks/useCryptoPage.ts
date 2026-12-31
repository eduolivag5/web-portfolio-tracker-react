import { cryptoApi, exchangeRatesApi } from '../api/endpoints'
import type {} from '../api/types'
import type { Fiat, PageData } from '../lib/crypto'
import { useApi } from './useApi'

/**
 * Datos de cripto (posiciones, monedas, operaciones, precios y tipo de cambio), compartidos por el
 * resumen y la pagina de operaciones: misma clave de cache, asi que pasar de una a otra es instantaneo.
 * Las monedas, operaciones y tipo de cambio se piden a la vez que se ponen al dia los precios (la API reutiliza la
 * consulta de los ultimos 100 s); las posiciones, en cuanto hay precios, porque su valor depende de ellos.
 */
export function useCryptoPage(currency: Fiat) {
  return useApi<PageData>(['crypto', 'page', currency], async () => {
    let priceError: unknown = null
    const prices = cryptoApi.refreshPrices().catch((err: unknown) => {
      priceError = err
      return null
    })
    const [refresh, holdings, assets, transactions, rates] = await Promise.all([
      prices,
      prices.then(() => cryptoApi.holdings(currency)),
      cryptoApi.assets(),
      cryptoApi.transactions(),
      exchangeRatesApi.latest().catch(() => []),
    ])
    const usdRate = rates.find((r) => r.currency === 'USD' && r.baseCurrency === 'EUR') ?? null
    return { holdings, assets, transactions, refresh, priceError, usdRate }
  })
}
