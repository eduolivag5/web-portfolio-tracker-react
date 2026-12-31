import { lazy, Suspense, useEffect } from 'react'
import { prefetchCommon } from './api/queries'
import { AppShellSkeleton } from './components/AppShellSkeleton'
import { useIsAuthenticated } from './lib/auth'
import { queryClient } from './lib/queryClient'
import { clearPersistedQueryCache, persistQueryCache } from './lib/queryPersist'
import Login from './pages/Login'

// Todo lo de dentro (paginas, graficos...) se descarga aparte: el login aparece antes
const loadAuthenticatedApp = () => import('./AuthenticatedApp')
const AuthenticatedApp = lazy(loadAuthenticatedApp)

export default function App() {
  const authenticated = useIsAuthenticated()

  useEffect(() => {
    if (!authenticated) {
      // Al cerrar o caducar la sesion se borran los datos ya descargados, de memoria y de la pestaña
      queryClient.clear()
      clearPersistedQueryCache()
      return
    }
    // Con sesion: los datos se piden ya, a la vez que se descarga el codigo de la web, y se guardan en la pestaña
    void loadAuthenticatedApp()
    prefetchCommon(queryClient)
    return persistQueryCache(queryClient)
  }, [authenticated])

  if (!authenticated) return <Login />

  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedApp />
    </Suspense>
  )
}
