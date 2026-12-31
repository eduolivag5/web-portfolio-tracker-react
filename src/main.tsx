import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { getToken } from './lib/auth'
import { queryClient } from './lib/queryClient'
import { restoreQueryCache } from './lib/queryPersist'

// Con sesion abierta (p. ej. al recargar), lo ultimo que se vio se pinta al momento y se actualiza en segundo plano
if (getToken()) restoreQueryCache(queryClient)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
