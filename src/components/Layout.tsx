import { ArrowLeftRight, CalendarRange, ChartLine, House, LogOut, PiggyBank, Plus, ShieldCheck, Wallet } from 'lucide-react'
import { Suspense, lazy, useLayoutEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useLiveSync } from '../hooks/useLiveSync'
import { usePriceRefresh } from '../hooks/usePriceRefresh'
import { PageSkeleton } from './AppShellSkeleton'
import { clearSession } from '../lib/auth'
import { AppLogo } from './AppLogo'

const links = [
  { to: '/', label: 'Inicio', icon: House },
  { to: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { to: '/cuentas', label: 'Cuentas', icon: Wallet },
  { to: '/inversiones', label: 'Inversiones', icon: ChartLine },
]

/** Solo en la barra lateral del PC: en movil la barra de abajo tiene 2 + boton + 2 y se llega desde Movimientos (o desde la prevision del Inicio). */
const desktopLinks = [
  { to: '/presupuesto', label: 'Presupuesto', icon: PiggyBank },
  { to: '/planificacion', label: 'Planificación', icon: CalendarRange },
]

/** Paginas que no estan en el menu y cuelgan de Movimientos: con ellas abiertas, se marca Movimientos. */
const underTransactions = ['/recurrentes', '/categorias', '/grupos']

/** Con las paginas de cripto abiertas se marca Inversiones (se llega a ellas desde alli). */
const underInvestments = ['/cripto']

/** Si un enlace del menu debe marcarse en esta ruta aunque no sea la suya. */
function isUnder(to: string, pathname: string, transactions: string[] = underTransactions): boolean {
  return (to === '/movimientos' && transactions.some((p) => pathname.startsWith(p))) || (to === '/inversiones' && underInvestments.some((p) => pathname.startsWith(p)))
}

const NewTransactionModal = lazy(() => import('./NewTransactionModal'))

export default function Layout() {
  const { pathname } = useLocation()
  // Con la web abierta, los datos se actualizan solos si cambian en la API (cada 30 s)
  useLiveSync()
  // Precios de cripto, acciones y fondos al dia en segundo plano (el patrimonio no los espera)
  usePriceRefresh()
  const [adding, setAdding] = useState(false)

  // Al cambiar de pagina se empieza arriba, sin animar el scroll (el smooth del CSS es para lo demas)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  return (
    <div className="min-h-screen lg:flex">
      {/* PC: barra lateral. En movil no hay barra superior: la navegacion va abajo (MobileNav) */}
      <aside className="sticky top-0 z-40 hidden h-screen w-60 shrink-0 border-r border-white/[0.07] bg-[#0a0a0b]/85 backdrop-blur-xl lg:block">
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 px-6 pt-8 pb-10">
            <AppLogo className="size-9 drop-shadow-[0_4px_16px_rgba(34,192,99,0.4)]" />
            <div className="leading-tight">
              <p className="font-semibold tracking-tight text-white">Mis finanzas</p>
              <p className="text-[11px] text-slate-500">Control de presupuesto</p>
            </div>
          </div>

          <div className="px-3 pb-5">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-[background-color,transform] hover:bg-primary-300 active:scale-[0.98]"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Nuevo movimiento
            </button>
          </div>

          <nav className="flex flex-col gap-1 px-3">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive: active }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
                    active || isUnder(to, pathname) ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive: active }) => {
                  const isActive = active || isUnder(to, pathname)
                  return (
                  <>
                    <Icon className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} strokeWidth={isActive ? 2.25 : 2} />
                    {label}
                  </>
                  )
                }}
              </NavLink>
            ))}
            {desktopLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
                    isActive ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} strokeWidth={isActive ? 2.25 : 2} />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-1 px-3 pb-6">
            <NavLink
              to="/seguridad"
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  isActive ? 'bg-white/[0.06] font-semibold text-white' : 'font-medium text-slate-400 hover:text-slate-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <ShieldCheck className={`size-[18px] ${isActive ? 'text-primary-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                  Seguridad
                </>
              )}
            </NavLink>
            <button
              type="button"
              onClick={clearSession}
              className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:text-slate-100"
            >
              <LogOut className="size-[18px] text-slate-500 group-hover:text-slate-300" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      {/* En movil: arriba se respeta el area segura (notch) y abajo queda hueco para la barra de navegacion */}
      <main className="min-w-0 flex-1 px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 lg:px-12 lg:py-10">
        <div key={pathname} className="mx-auto max-w-7xl animate-page-in">
          {/* Mientras llega el codigo de la pagina (solo la primera vez que se abre) */}
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <MobileNav onAdd={() => setAdding(true)} />

      {adding && (
        <Suspense fallback={null}>
          <NewTransactionModal onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </div>
  )
}

/**
 * Navegacion inferior en movil: una pastilla flotante solo con iconos (el nombre va en aria-label) y, en el centro,
 * el boton "+" para apuntar un movimiento desde cualquier pagina. El icono activo va dentro de un circulo.
 */
function MobileNav({ onAdd }: { onAdd: () => void }) {
  const { pathname } = useLocation()
  const half = links.length / 2
  const item = ({ to, label, icon: Icon }: (typeof links)[number]) => (
    <NavLink key={to} to={to} end={to === '/'} aria-label={label} title={label} className="group grid place-items-center">
      {({ isActive: active }) => {
        const isActive = active || isUnder(to, pathname, [...underTransactions, '/presupuesto', '/planificacion'])
        return (
          <span
            className={`grid size-11 place-items-center rounded-full transition-[background-color,transform] duration-300 ease-smooth group-active:scale-90 ${
              isActive ? 'bg-white/[0.1]' : ''
            }`}
          >
            <Icon
              className={`size-[22px] transition-colors duration-300 ${isActive ? 'text-white' : 'text-slate-500'}`}
              strokeWidth={isActive ? 2.25 : 1.9}
            />
          </span>
        )
      }}
    </NavLink>
  )

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:hidden"
    >
      <div className="grid w-full max-w-sm grid-cols-5 items-center rounded-full bg-[#161618]/90 px-2 py-2 shadow-[0_12px_40px_-10px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.08] backdrop-blur-xl">
        {links.slice(0, half).map(item)}
        <div className="grid place-items-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Nuevo movimiento"
            title="Nuevo movimiento"
            className="grid size-12 place-items-center rounded-full bg-primary-400 text-slate-950 shadow-[0_6px_20px_-4px_rgba(34,192,99,0.55)] transition-transform duration-200 ease-smooth active:scale-90"
          >
            <Plus className="size-6" strokeWidth={2.5} />
          </button>
        </div>
        {links.slice(half).map(item)}
      </div>
    </nav>
  )
}
