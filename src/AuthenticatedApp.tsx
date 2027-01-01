import { lazy, useEffect, type ComponentType } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'

/** Pagina que se descarga al entrar en ella; `preload` la descarga antes, sin mostrarla. */
function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return Object.assign(lazy(load), { preload: load })
}

// Cada pagina va en su propio archivo: al abrir la web solo se descarga la que se ve
const Dashboard = lazyPage(() => import('./pages/Dashboard'))
const Transactions = lazyPage(() => import('./pages/Transactions'))
const Recurring = lazyPage(() => import('./pages/Recurring'))
const Accounts = lazyPage(() => import('./pages/Accounts'))
const AccountDetail = lazyPage(() => import('./pages/AccountDetail'))
const Vacations = lazyPage(() => import('./pages/Vacations'))
const Crypto = lazyPage(() => import('./pages/Crypto'))
const CryptoOperations = lazyPage(() => import('./pages/CryptoOperations'))
const Investments = lazyPage(() => import('./pages/Investments'))
const InvestmentOperations = lazyPage(() => import('./pages/InvestmentOperations'))
const Categories = lazyPage(() => import('./pages/Categories'))
const Security = lazyPage(() => import('./pages/Security'))
const Groups = lazyPage(() => import('./pages/Groups'))
const Budget = lazyPage(() => import('./pages/Budget'))
const Planning = lazyPage(() => import('./pages/Planning'))
const GroupDetail = lazyPage(() => import('./pages/GroupDetail'))

const pages = [Dashboard, Transactions, Recurring, Accounts, Investments, InvestmentOperations, Crypto, CryptoOperations, Categories, Security, Groups, GroupDetail, Budget]

/** La web con sesion iniciada: va aparte del login, que asi carga mucho menos codigo. */
export default function AuthenticatedApp() {
  // Con la primera pagina ya en pantalla, el resto se descarga en segundo plano: cambiar de pagina no espera
  useEffect(() => {
    const preloadAll = () => pages.forEach((page) => void page.preload())
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(preloadAll, { timeout: 3000 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(preloadAll, 1500)
    return () => clearTimeout(id)
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="movimientos" element={<Transactions />} />
          <Route path="recurrentes" element={<Recurring />} />
          <Route path="cuentas" element={<Accounts />} />
          <Route path="cuentas/:id" element={<AccountDetail />} />
          <Route path="inversiones" element={<Investments />} />
          <Route path="inversiones/operaciones" element={<InvestmentOperations />} />
          <Route path="cripto" element={<Crypto />} />
          <Route path="cripto/operaciones" element={<CryptoOperations />} />
          <Route path="categorias" element={<Categories />} />
          <Route path="presupuesto" element={<Budget />} />
          <Route path="planificacion" element={<Planning />} />
          <Route path="planificacion/vacaciones" element={<Vacations />} />
          <Route path="grupos" element={<Groups />} />
          <Route path="grupos/:id" element={<GroupDetail />} />
          <Route path="seguridad" element={<Security />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
