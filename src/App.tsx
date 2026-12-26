import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import Accounts from './pages/Accounts'
import Categories from './pages/Categories'
import Crypto from './pages/Crypto'
import CryptoOperations from './pages/CryptoOperations'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="movimientos" element={<Transactions />} />
          <Route path="cuentas" element={<Accounts />} />
          <Route path="cripto" element={<Crypto />} />
          <Route path="cripto/operaciones" element={<CryptoOperations />} />
          <Route path="categorias" element={<Categories />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
