import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { cryptoApi, investmentsApi } from '../api/endpoints'

/** Cada cuanto se ponen al dia los precios con la web abierta (la API reutiliza los de los ultimos 100 s). */
const PRICE_REFRESH_MS = 5 * 60_000

/**
 * Pone al dia los precios de cripto en segundo plano: el patrimonio se pinta enseguida con los ultimos precios
 * guardados y, si llegan precios nuevos, se recalcula. Antes, el patrimonio esperaba a esta llamada (que consulta un
 * servicio externo) antes de pedirse.
 */
export function usePriceRefresh() {
  const queryClient = useQueryClient()

  useEffect(() => {
    let last: string | null = null
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      cryptoApi
        .refreshPrices()
        .then((result) => {
          if (last !== null && result.refreshedAt !== last) {
            void queryClient.invalidateQueries({ queryKey: ['net-worth'] })
            void queryClient.invalidateQueries({ queryKey: ['crypto', 'page'] })
            void queryClient.invalidateQueries({ queryKey: ['crypto', 'evolution'] })
          }
          // La primera vez tambien: los datos guardados pueden ser de antes de estos precios
          if (last === null) void queryClient.invalidateQueries({ queryKey: ['net-worth', 'current'] })
          last = result.refreshedAt
        })
        .catch(() => undefined)
    }
    // Acciones, ETF y fondos: igual, con su propia consulta
    let lastMarket: string | null = null
    const refreshMarket = () => {
      if (document.visibilityState !== 'visible') return
      investmentsApi
        .refreshPrices()
        .then((result) => {
          if (lastMarket !== null && result.refreshedAt !== lastMarket) {
            void queryClient.invalidateQueries({ queryKey: ['net-worth'] })
            void queryClient.invalidateQueries({ queryKey: ['investments'] })
          }
          if (lastMarket === null && result.quotes.length > 0) void queryClient.invalidateQueries({ queryKey: ['net-worth', 'current'] })
          lastMarket = result.refreshedAt
        })
        .catch(() => undefined)
    }
    const refreshAll = () => {
      refresh()
      refreshMarket()
    }
    refreshAll()
    const timer = setInterval(refreshAll, PRICE_REFRESH_MS)
    document.addEventListener('visibilitychange', refreshAll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshAll)
    }
  }, [queryClient])
}
