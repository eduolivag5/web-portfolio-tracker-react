import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import { useIsAuthenticated } from './lib/auth'
import { queryClient } from './lib/queryClient'
import Accounts from './pages/Accounts'
import Categories from './pages/Categories'
import Crypto from './pages/Crypto'
import CryptoOperations from './pages/CryptoOperations'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Recurring from './pages/Recurring'
import Security from './pages/Security'
import Transactions from './pages/Transactions'

export default function App() {
  const authenticated = useIsAuthenticated()

  // Al cerrar o caducar la sesion se borran de memoria los datos ya descargados
  useEffect(() => {
    if (!authenticated) queryClient.clear()
  }, [authenticated])

  if (!authenticated) return <Login />

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="movimientos" element={<Transactions />} />
          <Route path="recurrentes" element={<Recurring />} />
          <Route path="cuentas" element={<Accounts />} />
          <Route path="cripto" element={<Crypto />} />
          <Route path="cripto/operaciones" element={<CryptoOperations />} />
          <Route path="categorias" element={<Categories />} />
          <Route path="seguridad" element={<Security />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
