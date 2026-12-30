import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { checkForChanges, LIVE_SYNC_INTERVAL_MS, resetLiveSync } from '../lib/liveSync'

/**
 * Mientras la web esta abierta y visible, comprueba cada 30 s si hay cambios en la API y recarga lo que se ve.
 * Con la pestaña oculta (o el movil bloqueado) no pregunta; al volver, comprueba al momento.
 */
export function useLiveSync() {
  const queryClient = useQueryClient()

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void checkForChanges(queryClient)
    }
    check()
    const timer = setInterval(check, LIVE_SYNC_INTERVAL_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      resetLiveSync()
    }
  }, [queryClient])
}
