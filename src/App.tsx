import { lazy, Suspense, useEffect } from 'react'
import { useIsAuthenticated } from './lib/auth'
import { queryClient } from './lib/queryClient'
import Login from './pages/Login'

// Todo lo de dentro (paginas, graficos...) se descarga aparte: el login aparece antes
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'))

export default function App() {
  const authenticated = useIsAuthenticated()

  // Al cerrar o caducar la sesion se borran de memoria los datos ya descargados
  useEffect(() => {
    if (!authenticated) queryClient.clear()
  }, [authenticated])

  if (!authenticated) return <Login />

  return (
    <Suspense fallback={null}>
      <AuthenticatedApp />
    </Suspense>
  )
}
